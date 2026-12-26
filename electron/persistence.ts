import fs from 'fs';
import os from 'os';
import path from 'path';
import { app } from 'electron';
import { AppSettings, Conversation, InstalledModel, ProjectRef } from './types';

function getDataDir(): string {
  const dir = path.join(app.getPath('userData'), 'aetherity-data');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function readJson<T>(filename: string, fallback: T): T {
  const filePath = path.join(getDataDir(), filename);
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(filename: string, data: T): void {
  const filePath = path.join(getDataDir(), filename);
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

export function getDefaultSettings(): AppSettings {
  const downloads = path.join(os.homedir(), 'Downloads');
  const rawName = os.userInfo().username || 'Developer';
  const userName = rawName.charAt(0).toUpperCase() + rawName.slice(1);
  return {
    userName,
    interfaceLayout: 'engineering',
    permissionMode: 'ask',
    remotePermissionMode: 'ask',
    sendKey: 'enter',
    queuedMessages: 'queue',
    accentColor: 'silver',
    enginePort: 18421,
    customEnginePath: null,
    contextSize: 16384,
    gpuLayers: 99,
    flashAttn: true,
    kvCacheQuant: 'q8_0',
    extraServerFlags: '',
    pluginsEnabled: {
      workspace: true,
      powershell: true,
      ssh: true,
      browser: true,
    },
    customPlugins: [],
    automations: [],
    fastModelId: null,
    thinkingModelId: null,
    thinkingMode: 'fast',
    externalEnabled: false,
    externalMode: 'openai',
    externalBaseUrl: 'http://127.0.0.1:11434/v1',
    externalInvokeUrl: '',
    externalApiKey: '',
    externalFastModel: 'qwen3-coder:30b',
    externalThinkingModel: 'qwen3:30b',
    externalBearerModel: '',
    sshHosts: [],
    openLinksIn: 'builtin',
    downloadLocation: downloads,
    allowedUrls: ['localhost', '127.0.0.1'],
    deniedUrls: [],
    browserAllowAll: false,
  };
}

export class PersistenceStore {
  getSettings(): AppSettings {
    return { ...getDefaultSettings(), ...readJson<Partial<AppSettings>>('settings.json', {}) };
  }

  saveSettings(settings: AppSettings): AppSettings {
    writeJson('settings.json', settings);
    return settings;
  }

  getConversations(): Conversation[] {
    return readJson<Conversation[]>('conversations.json', []);
  }

  saveConversations(conversations: Conversation[]): void {
    writeJson('conversations.json', conversations);
  }

  upsertConversation(conv: Conversation): Conversation[] {
    const all = this.getConversations();
    const idx = all.findIndex((c) => c.id === conv.id);
    if (idx >= 0) {
      all[idx] = conv;
    } else {
      all.unshift(conv);
    }
    all.sort((a, b) => b.updatedAt - a.updatedAt);
    this.saveConversations(all);
    return all;
  }

  deleteConversation(id: string): Conversation[] {
    const filtered = this.getConversations().filter((c) => c.id !== id);
    this.saveConversations(filtered);
    return filtered;
  }

  getProjects(): ProjectRef[] {
    return readJson<ProjectRef[]>('projects.json', []);
  }

  addProject(projectPath: string): ProjectRef[] {
    const normalized = path.resolve(projectPath);
    const name = path.basename(normalized) || normalized;
    const all = this.getProjects().filter((p) => p.path.toLowerCase() !== normalized.toLowerCase());
    all.unshift({ name, path: normalized, lastOpenedAt: Date.now() });
    const trimmed = all.slice(0, 20);
    writeJson('projects.json', trimmed);
    return trimmed;
  }

  getInstalledModels(): InstalledModel[] {
    const list = readJson<InstalledModel[]>('models.json', []);
    return list.filter((m) => fs.existsSync(m.filePath));
  }

  saveInstalledModels(models: InstalledModel[]): void {
    writeJson('models.json', models);
  }
}
