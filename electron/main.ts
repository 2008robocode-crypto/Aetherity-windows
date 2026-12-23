import path from 'path';
import crypto from 'crypto';
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { PersistenceStore } from './persistence';
import { ModelStore } from './modelStore';
import { EngineManager } from './engineManager';
import { AgentLoopManager } from './agentLoop';
import {
  flattenWorkspaceFiles,
  listWorkspaceTree,
  readRawWorkspaceFile,
  revertCheckpoint,
} from './workspaceAgent';
import { AppSettings, Conversation, ThinkingMode } from './types';

let mainWindow: BrowserWindow | null = null;
const store = new PersistenceStore();
const modelStore = new ModelStore(store);
const engine = new EngineManager();
const agent = new AgentLoopManager(store, engine);

function send(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#07080a',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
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
  ipcMain.handle('settings:save', (_e, next: AppSettings) => store.saveSettings(next));

  // Conversations
  ipcMain.handle('conversations:list', () => store.getConversations());
  ipcMain.handle('conversations:create', (_e, projectPath: string | null) => {
    const conv: Conversation = {
      id: crypto.randomUUID(),
      title: 'New Conversation',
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

  // Models
  ipcMain.handle('models:catalog', () => modelStore.getCatalog());
  ipcMain.handle('models:installed', () => modelStore.getInstalled());
  ipcMain.handle('models:download', (_e, catalogId: string) =>
    modelStore.downloadCatalogModel(catalogId, (progress) => send('download:progress', progress))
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

  // Engine
  ipcMain.handle('engine:status', () => engine.getStatus());
  ipcMain.handle('engine:install', () =>
    engine.installVulkanEngine((progress) => send('download:progress', progress))
  );
  ipcMain.handle('engine:cancelInstall', () => engine.cancelInstall());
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

app.whenReady().then(() => {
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
