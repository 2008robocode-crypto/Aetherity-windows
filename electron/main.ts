import path from 'path';
import crypto from 'crypto';
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { PersistenceStore } from './persistence';
import { getModelsDir, ModelStore } from './modelStore';
import { EngineManager } from './engineManager';
import { AgentLoopManager } from './agentLoop';
import {
  createNewWorkspaceFile,
  createNewWorkspaceFolder,
  flattenWorkspaceFiles,
  getWorkspaceGitInfo,
  listWorkspaceTree,
  readRawWorkspaceFile,
  revertCheckpoint,
  saveRawWorkspaceFile,
} from './workspaceAgent';
import { importSshConfigHosts, runLocalCommand, runSshCommand } from './shellRunner';
import {
  AppSettings,
  BrowserCommandRequest,
  BrowserCommandResult,
  Conversation,
  SshHost,
  TerminalEntry,
  ThinkingMode,
} from './types';

let mainWindow: BrowserWindow | null = null;
const pendingBrowser = new Map<string, (res: BrowserCommandResult) => void>();

const store = new PersistenceStore();
const modelStore = new ModelStore(store);
const engine = new EngineManager();

function send(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

const agent = new AgentLoopManager(store, engine, {
  onTerminalEntry: (entry: TerminalEntry) => send('terminal:entry', entry),
  execBrowserCommand: (req: BrowserCommandRequest) =>
    new Promise<BrowserCommandResult>((resolve) => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        resolve({ requestId: req.requestId, ok: false, error: 'Window unavailable' });
        return;
      }
      const timer = setTimeout(() => {
        pendingBrowser.delete(req.requestId);
        resolve({ requestId: req.requestId, ok: false, error: 'Browser command timed out.' });
      }, 25_000);

      pendingBrowser.set(req.requestId, (res) => {
        clearTimeout(timer);
        resolve(res);
      });
      send('browser:command', req);
    }),
});

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1420,
    height: 880,
    minWidth: 980,
    minHeight: 620,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#050608',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('maximize', () => send('window:maximized', true));
  mainWindow.on('unmaximize', () => send('window:maximized', false));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

engine.setStatusListener((status) => {
  send('engine:status', status);
});

function registerIpc(): void {
  // Window controls
  ipcMain.handle('window:minimize', () => mainWindow?.minimize());
  ipcMain.handle('window:toggleMaximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });
  ipcMain.handle('window:close', () => mainWindow?.close());
  ipcMain.handle('window:isMaximized', () => mainWindow?.isMaximized() ?? false);

  // Settings
  ipcMain.handle('settings:get', () => store.getSettings());
  ipcMain.handle('settings:save', (_e, next: AppSettings) => {
    engine.setCustomExecutablePath(next.customEnginePath ?? null);
    return store.saveSettings(next);
  });

  // Conversations
  ipcMain.handle('conversations:list', () => store.getConversations());
  ipcMain.handle('conversations:create', (_e, projectPath: string | null) => {
    const conv: Conversation = {
      id: crypto.randomUUID(),
      title: 'New Thread',
      projectPath,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
      checkpoints: [],
    };
    const all = store.upsertConversation(conv);
    return { conversation: conv, conversations: all };
  });
  ipcMain.handle('conversations:updateProject', (_e, id: string, projectPath: string | null) => {
    const all = store.getConversations();
    const conv = all.find((c) => c.id === id);
    if (!conv) return null;
    conv.projectPath = projectPath;
    conv.updatedAt = Date.now();
    store.upsertConversation(conv);
    return conv;
  });
  ipcMain.handle('conversations:delete', (_e, id: string) => store.deleteConversation(id));

  // Projects / Workspace
  ipcMain.handle('projects:list', () => store.getProjects());
  ipcMain.handle('projects:pickFolder', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Open Project Folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const chosen = res.filePaths[0];
    const projects = store.addProject(chosen);
    return { path: chosen, projects };
  });
  ipcMain.handle('workspace:tree', (_e, projectPath: string) => listWorkspaceTree(projectPath));
  ipcMain.handle('workspace:flatFiles', (_e, projectPath: string) => flattenWorkspaceFiles(projectPath));
  ipcMain.handle('workspace:readFile', (_e, projectPath: string, relPath: string) =>
    readRawWorkspaceFile(projectPath, relPath)
  );
  ipcMain.handle('workspace:saveFile', (_e, projectPath: string, relPath: string, content: string) =>
    saveRawWorkspaceFile(projectPath, relPath, content)
  );
  ipcMain.handle('workspace:createFile', (_e, projectPath: string, relPath: string) =>
    createNewWorkspaceFile(projectPath, relPath)
  );
  ipcMain.handle('workspace:createFolder', (_e, projectPath: string, relPath: string) =>
    createNewWorkspaceFolder(projectPath, relPath)
  );
  ipcMain.handle('workspace:gitInfo', (_e, projectPath: string) =>
    getWorkspaceGitInfo(projectPath)
  );
  ipcMain.handle('workspace:reveal', (_e, targetPath: string) => shell.showItemInFolder(targetPath));

  // Checkpoints / Undo
  ipcMain.handle('checkpoint:revert', (_e, conversationId: string, checkpointId: string) => {
    const all = store.getConversations();
    const conv = all.find((c) => c.id === conversationId);
    if (!conv) throw new Error('Conversation not found.');
    const cp = conv.checkpoints.find((c) => c.id === checkpointId);
    if (!cp) throw new Error('Checkpoint not found.');
    if (cp.reverted) return conv;
    revertCheckpoint(cp);
    cp.reverted = true;
    conv.updatedAt = Date.now();
    store.upsertConversation(conv);
    return conv;
  });
  ipcMain.handle('checkpoint:revertAll', (_e, conversationId: string) => {
    const all = store.getConversations();
    const conv = all.find((c) => c.id === conversationId);
    if (!conv) throw new Error('Conversation not found.');
    for (let i = conv.checkpoints.length - 1; i >= 0; i--) {
      const cp = conv.checkpoints[i];
      if (!cp.reverted) {
        try {
          revertCheckpoint(cp);
          cp.reverted = true;
        } catch {
          // ignore already-removed files
        }
      }
    }
    conv.updatedAt = Date.now();
    store.upsertConversation(conv);
    return conv;
  });

  // Shell & SSH
  ipcMain.handle('terminal:run', async (_e, command: string, cwd: string | null) => {
    const res = await runLocalCommand(command, cwd);
    const entry: TerminalEntry = {
      id: crypto.randomUUID(),
      source: 'user',
      target: cwd || 'PowerShell',
      command,
      stdout: res.stdout,
      stderr: res.stderr,
      exitCode: res.exitCode,
      durationMs: res.durationMs,
      timestamp: Date.now(),
    };
    send('terminal:entry', entry);
    return entry;
  });
  ipcMain.handle('ssh:importConfig', () => importSshConfigHosts());
  ipcMain.handle('ssh:test', async (_e, host: SshHost) => {
    const res = await runSshCommand(host, 'echo AETHERITY_SSH_OK && uname -a', 15_000);
    return res;
  });
  ipcMain.handle('dialog:pickKeyFile', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Select SSH Private Key',
      properties: ['openFile'],
      filters: [
        { name: 'SSH Keys', extensions: ['pem', 'key', 'ppk', 'pub'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    return res.canceled ? null : res.filePaths[0] ?? null;
  });

  // Browser subagent RPC result from renderer <webview>
  ipcMain.handle('browser:result', (_e, res: BrowserCommandResult) => {
    const resolver = pendingBrowser.get(res.requestId);
    if (resolver) {
      pendingBrowser.delete(res.requestId);
      resolver(res);
    }
  });

  // Models
  ipcMain.handle('models:catalog', () => modelStore.getCatalog());
  ipcMain.handle('models:installed', () => modelStore.getInstalled());
  ipcMain.handle('models:download', (_e, catalogId: string) =>
    modelStore.downloadCatalogModel(catalogId, (progress) => send('download:progress', progress))
  );
  ipcMain.handle('models:downloadCustom', (_e, repoOrUrl: string, filename: string) =>
    modelStore.downloadCustomHfModel(repoOrUrl, filename, (progress) =>
      send('download:progress', progress)
    )
  );
  ipcMain.handle('models:cancelDownload', (_e, id: string) => modelStore.cancelDownload(id));
  ipcMain.handle('models:importLocal', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Import Local GGUF Model',
      properties: ['openFile'],
      filters: [{ name: 'GGUF Models', extensions: ['gguf'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return modelStore.importLocalGguf(res.filePaths[0]);
  });
  ipcMain.handle('models:remove', (_e, modelId: string, deleteFile: boolean) =>
    modelStore.removeModel(modelId, deleteFile)
  );
  ipcMain.handle('models:openFolder', () => shell.openPath(getModelsDir()));

  // Engine
  ipcMain.handle('engine:status', () => engine.getStatus());
  ipcMain.handle('engine:install', () =>
    engine.installVulkanEngine((progress) => send('download:progress', progress))
  );
  ipcMain.handle('engine:cancelInstall', () => engine.cancelInstall());
  ipcMain.handle('engine:openFolder', () => shell.openPath(engine.getEngineFolder()));
  ipcMain.handle('engine:browseExe', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Select llama-server.exe',
      properties: ['openFile'],
      filters: [{ name: 'Executable', extensions: ['exe'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    const chosen = res.filePaths[0];
    const next = store.getSettings();
    next.customEnginePath = chosen;
    store.saveSettings(next);
    engine.setCustomExecutablePath(chosen);
    return engine.getStatus();
  });
  ipcMain.handle(
    'external:test',
    async (
      _e,
      mode: 'openai' | 'bearer',
      url: string,
      apiKey: string,
      model?: string
    ) => {
      const clean = url.trim().replace(/\/+$/, '');
      if (!clean) {
        return {
          ok: false,
          error: mode === 'bearer' ? 'Invoke URL is required.' : 'Base URL is required.',
        };
      }
      try {
        const headers: Record<string, string> = {};
        const cleanKey = apiKey
          .trim()
          .replace(/^Bearer\s+/i, '')
          .replace(/^["']|["']$/g, '')
          .trim();
        if (cleanKey) headers.Authorization = `Bearer ${cleanKey}`;

        if (mode === 'bearer') {
          if (!model?.trim()) return { ok: false, error: 'Model ID is required.' };
          headers['Content-Type'] = 'application/json';
          const res = await fetch(clean, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              model: model.trim(),
              messages: [{ role: 'user', content: 'ping' }],
              max_tokens: 1,
              stream: false,
            }),
          });
          if (!res.ok) {
            const txt = await res.text().catch(() => '');
            return { ok: false, error: `HTTP ${res.status}${txt ? `: ${txt.slice(0, 140)}` : ''}` };
          }
          return { ok: true, count: 1, sample: [model.trim()] };
        }

        const res = await fetch(`${clean}/models`, { headers });
        if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
        const json = (await res.json()) as { data?: Array<{ id?: string }> };
        const models = (json.data ?? []).map((m) => m.id || '').filter(Boolean);
        return { ok: true, count: models.length, sample: models.slice(0, 6) };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
    }
  );
  ipcMain.handle('engine:start', async (_e, modelId: string) => {
    const settings = store.getSettings();
    const model = store.getInstalledModels().find((m) => m.id === modelId);
    if (!model) throw new Error('Selected model is not installed.');
    await engine.startModel(model.filePath, model.id, model.name, settings);
    return engine.getStatus();
  });
  ipcMain.handle('engine:stop', async () => {
    await engine.stop();
    return engine.getStatus();
  });

  // Agent
  ipcMain.handle(
    'agent:send',
    (_e, conversationId: string, text: string, mentions: string[], mode?: ThinkingMode) =>
      agent.runTurn(conversationId, text, mentions, mode, (ev) => send('agent:event', ev))
  );
  ipcMain.handle('agent:stop', () => agent.stop());
  ipcMain.handle('agent:approve', (_e, toolCallId: string, approved: boolean) =>
    agent.resolveApproval(toolCallId, approved)
  );
  ipcMain.handle('shell:openExternal', (_e, url: string) => shell.openExternal(url));
  ipcMain.handle('dialog:pickFolder', async () => {
    if (!mainWindow) return null;
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory', 'createDirectory'],
    });
    return res.canceled ? null : res.filePaths[0] ?? null;
  });
}

app.on('web-contents-created', (_event, contents) => {
  if (contents.getType() === 'webview') {
    contents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url)) {
        contents.loadURL(url).catch(() => {});
      }
      return { action: 'deny' };
    });
  }
});

app.whenReady().then(() => {
  const initialSettings = store.getSettings();
  if (initialSettings.customEnginePath) {
    engine.setCustomExecutablePath(initialSettings.customEnginePath);
  }
  registerIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', async () => {
  agent.stop();
  await engine.stop();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
