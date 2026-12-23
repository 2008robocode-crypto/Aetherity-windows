import { contextBridge, ipcRenderer } from 'electron';
import {
  AgentStreamEvent,
  AppSettings,
  BrowserCommandRequest,
  BrowserCommandResult,
  CommandResult,
  Conversation,
  DownloadProgress,
  EngineStatus,
  FileEntry,
  InstalledModel,
  ModelCatalogEntry,
  ProjectRef,
  SshHost,
  TerminalEntry,
  ThinkingMode,
} from './types';

const api = {
  window: {
    minimize: (): Promise<void> => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: (): Promise<boolean> => ipcRenderer.invoke('window:toggleMaximize'),
    close: (): Promise<void> => ipcRenderer.invoke('window:close'),
    isMaximized: (): Promise<boolean> => ipcRenderer.invoke('window:isMaximized'),
    onMaximizedChange: (cb: (val: boolean) => void) => {
      const listener = (_e: unknown, val: boolean) => cb(val);
      ipcRenderer.on('window:maximized', listener);
      return () => ipcRenderer.removeListener('window:maximized', listener);
    },
  },
  settings: {
    get: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
    save: (next: AppSettings): Promise<AppSettings> => ipcRenderer.invoke('settings:save', next),
  },
  conversations: {
    list: (): Promise<Conversation[]> => ipcRenderer.invoke('conversations:list'),
    create: (
      projectPath: string | null
    ): Promise<{ conversation: Conversation; conversations: Conversation[] }> =>
      ipcRenderer.invoke('conversations:create', projectPath),
    updateProject: (id: string, projectPath: string | null): Promise<Conversation | null> =>
      ipcRenderer.invoke('conversations:updateProject', id, projectPath),
    delete: (id: string): Promise<Conversation[]> => ipcRenderer.invoke('conversations:delete', id),
  },
  projects: {
    list: (): Promise<ProjectRef[]> => ipcRenderer.invoke('projects:list'),
    pickFolder: (): Promise<{ path: string; projects: ProjectRef[] } | null> =>
      ipcRenderer.invoke('projects:pickFolder'),
  },
  workspace: {
    tree: (projectPath: string): Promise<FileEntry[]> =>
      ipcRenderer.invoke('workspace:tree', projectPath),
    flatFiles: (projectPath: string): Promise<string[]> =>
      ipcRenderer.invoke('workspace:flatFiles', projectPath),
    readFile: (projectPath: string, relPath: string): Promise<string> =>
      ipcRenderer.invoke('workspace:readFile', projectPath, relPath),
    reveal: (targetPath: string): Promise<void> => ipcRenderer.invoke('workspace:reveal', targetPath),
  },
  checkpoint: {
    revert: (conversationId: string, checkpointId: string): Promise<Conversation> =>
      ipcRenderer.invoke('checkpoint:revert', conversationId, checkpointId),
  },
  terminal: {
    run: (command: string, cwd: string | null): Promise<TerminalEntry> =>
      ipcRenderer.invoke('terminal:run', command, cwd),
    onEntry: (cb: (entry: TerminalEntry) => void) => {
      const listener = (_e: unknown, entry: TerminalEntry) => cb(entry);
      ipcRenderer.on('terminal:entry', listener);
      return () => ipcRenderer.removeListener('terminal:entry', listener);
    },
  },
  ssh: {
    importConfig: (): Promise<SshHost[]> => ipcRenderer.invoke('ssh:importConfig'),
    test: (host: SshHost): Promise<CommandResult> => ipcRenderer.invoke('ssh:test', host),
    pickKeyFile: (): Promise<string | null> => ipcRenderer.invoke('dialog:pickKeyFile'),
  },
  browser: {
    onCommand: (cb: (req: BrowserCommandRequest) => void) => {
      const listener = (_e: unknown, req: BrowserCommandRequest) => cb(req);
      ipcRenderer.on('browser:command', listener);
      return () => ipcRenderer.removeListener('browser:command', listener);
    },
    sendResult: (res: BrowserCommandResult): Promise<void> =>
      ipcRenderer.invoke('browser:result', res),
  },
  models: {
    catalog: (): Promise<ModelCatalogEntry[]> => ipcRenderer.invoke('models:catalog'),
    installed: (): Promise<InstalledModel[]> => ipcRenderer.invoke('models:installed'),
    download: (catalogId: string): Promise<InstalledModel> =>
      ipcRenderer.invoke('models:download', catalogId),
    cancelDownload: (id: string): Promise<void> => ipcRenderer.invoke('models:cancelDownload', id),
    importLocal: (): Promise<InstalledModel | null> => ipcRenderer.invoke('models:importLocal'),
    remove: (modelId: string, deleteFile: boolean): Promise<InstalledModel[]> =>
      ipcRenderer.invoke('models:remove', modelId, deleteFile),
    openFolder: (): Promise<string> => ipcRenderer.invoke('models:openFolder'),
  },
  engine: {
    status: (): Promise<EngineStatus> => ipcRenderer.invoke('engine:status'),
    install: (): Promise<string> => ipcRenderer.invoke('engine:install'),
    cancelInstall: (): Promise<void> => ipcRenderer.invoke('engine:cancelInstall'),
    openFolder: (): Promise<string> => ipcRenderer.invoke('engine:openFolder'),
    browseExe: (): Promise<EngineStatus | null> => ipcRenderer.invoke('engine:browseExe'),
    start: (modelId: string): Promise<EngineStatus> => ipcRenderer.invoke('engine:start', modelId),
    stop: (): Promise<EngineStatus> => ipcRenderer.invoke('engine:stop'),
    onStatus: (cb: (status: EngineStatus) => void) => {
      const listener = (_e: unknown, s: EngineStatus) => cb(s);
      ipcRenderer.on('engine:status', listener);
      return () => ipcRenderer.removeListener('engine:status', listener);
    },
  },
  external: {
    test: (
      baseUrl: string,
      apiKey: string
    ): Promise<{ ok: boolean; count?: number; sample?: string[]; error?: string }> =>
      ipcRenderer.invoke('external:test', baseUrl, apiKey),
  },
  downloads: {
    onProgress: (cb: (p: DownloadProgress) => void) => {
      const listener = (_e: unknown, p: DownloadProgress) => cb(p);
      ipcRenderer.on('download:progress', listener);
      return () => ipcRenderer.removeListener('download:progress', listener);
    },
  },
  agent: {
    send: (
      conversationId: string,
      text: string,
      mentions: string[],
      mode?: ThinkingMode
    ): Promise<Conversation> => ipcRenderer.invoke('agent:send', conversationId, text, mentions, mode),
    stop: (): Promise<void> => ipcRenderer.invoke('agent:stop'),
    approve: (toolCallId: string, approved: boolean): Promise<void> =>
      ipcRenderer.invoke('agent:approve', toolCallId, approved),
    onEvent: (cb: (ev: AgentStreamEvent) => void) => {
      const listener = (_e: unknown, ev: AgentStreamEvent) => cb(ev);
      ipcRenderer.on('agent:event', listener);
      return () => ipcRenderer.removeListener('agent:event', listener);
    },
  },
  shell: {
    openExternal: (url: string): Promise<void> => ipcRenderer.invoke('shell:openExternal', url),
  },
  dialog: {
    pickFolder: (): Promise<string | null> => ipcRenderer.invoke('dialog:pickFolder'),
  },
};

contextBridge.exposeInMainWorld('aetherity', api);

export type AetherityAPI = typeof api;
