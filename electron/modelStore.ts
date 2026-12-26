import fs from 'fs';
import http from 'http';
import https from 'https';
import path from 'path';
import crypto from 'crypto';
import { app } from 'electron';
import { DownloadProgress, InstalledModel, ModelCatalogEntry } from './types';
import { PersistenceStore } from './persistence';

export const MODEL_CATALOG: ModelCatalogEntry[] = [
  {
    id: 'qwen3-coder-30b-iq4xs',
    name: 'Qwen3-Coder 30B A3B (IQ4_XS)',
    family: 'Qwen3-Coder',
    repo: 'unsloth/Qwen3-Coder-30B-A3B-Instruct-GGUF',
    filename: 'Qwen3-Coder-30B-A3B-Instruct-IQ4_XS.gguf',
    quant: 'IQ4_XS',
    sizeGB: 16.4,
    ramHint: 'Fits tight in 16 GB VRAM / smooth on 32 GB unified',
    role: 'fast',
    supportsThinking: false,
    recommended: true,
    description: 'MoE (30.5B total / 3.3B active). Blazing-fast direct code edits & strong native tool calling. Non-thinking only.',
  },
  {
    id: 'qwen3-coder-30b-q4km',
    name: 'Qwen3-Coder 30B A3B (Q4_K_M)',
    family: 'Qwen3-Coder',
    repo: 'unsloth/Qwen3-Coder-30B-A3B-Instruct-GGUF',
    filename: 'Qwen3-Coder-30B-A3B-Instruct-Q4_K_M.gguf',
    quant: 'Q4_K_M',
    sizeGB: 18.6,
    ramHint: 'Needs ~21–22 GB unified memory (32 GB Ryzen AI MAX+ ideal)',
    role: 'fast',
    supportsThinking: false,
    description: 'Higher-precision 4-bit quant of Qwen3-Coder 30B A3B. Best coding accuracy for 32 GB unified memory.',
  },
  {
    id: 'qwen3-30b-a3b-iq4xs',
    name: 'Qwen3 30B A3B Hybrid (IQ4_XS)',
    family: 'Qwen3',
    repo: 'unsloth/Qwen3-30B-A3B-GGUF',
    filename: 'Qwen3-30B-A3B-IQ4_XS.gguf',
    quant: 'IQ4_XS',
    sizeGB: 16.4,
    ramHint: 'Supports both Fast & Thinking on one model',
    role: 'hybrid',
    supportsThinking: true,
    recommended: true,
    description: 'Single-model Fast + Thinking toggle! Uses enable_thinking on/off for snappy edits or deep <think> reasoning.',
  },
  {
    id: 'qwen3-14b-q4km',
    name: 'Qwen3 14B Hybrid (Q4_K_M)',
    family: 'Qwen3',
    repo: 'unsloth/Qwen3-14B-GGUF',
    filename: 'Qwen3-14B-Q4_K_M.gguf',
    quant: 'Q4_K_M',
    sizeGB: 9.0,
    ramHint: 'Comfortable in 16 GB VRAM with 32k context',
    role: 'thinking',
    supportsThinking: true,
    description: 'Great compact Thinking companion when you want generous KV cache headroom alongside fast edits.',
  },
  {
    id: 'qwen25-coder-14b-q4km',
    name: 'Qwen2.5-Coder 14B (Q4_K_M)',
    family: 'Qwen2.5-Coder',
    repo: 'unsloth/Qwen2.5-Coder-14B-Instruct-GGUF',
    filename: 'Qwen2.5-Coder-14B-Instruct-Q4_K_M.gguf',
    quant: 'Q4_K_M',
    sizeGB: 9.0,
    ramHint: 'Zero spill inside 16 GB VRAM',
    role: 'compact',
    supportsThinking: false,
    description: 'Reliable dense coding model with crisp syntax adherence and fast responses on 16 GB VRAM.',
  },
];

export function getModelsDir(): string {
  const dir = path.join(app.getPath('userData'), 'models');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function downloadFileWithProgress(
  url: string,
  destPath: string,
  id: string,
  label: string,
  kind: 'model' | 'engine',
  onProgress: (p: DownloadProgress) => void,
  signal: AbortSignal,
  redirectsLeft = 10
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error('Cancelled'));
      return;
    }

    const client = url.startsWith('https://') ? https : http;
    const partPath = `${destPath}.part`;
    let existingBytes = 0;
    try {
      if (fs.existsSync(partPath)) {
        existingBytes = fs.statSync(partPath).size;
      }
    } catch {
      existingBytes = 0;
    }

    const headers: Record<string, string> = {
      'User-Agent': 'Aetherity-Desktop/1.1',
      Accept: '*/*',
    };
    if (existingBytes > 0 && kind === 'model') {
      headers.Range = `bytes=${existingBytes}-`;
    }

    const req = client.get(
      url,
      { headers },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) {
            reject(new Error('Too many redirects'));
            return;
          }
          const nextUrl = new URL(res.headers.location, url).toString();
          downloadFileWithProgress(nextUrl, destPath, id, label, kind, onProgress, signal, redirectsLeft - 1)
            .then(resolve)
            .catch(reject);
          return;
        }

        // If server returns 416 Range Not Satisfiable, file may already be complete
        if (status === 416 && existingBytes > 0) {
          res.resume();
          try {
            if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
            fs.renameSync(partPath, destPath);
            onProgress({
              id,
              label,
              kind,
              receivedBytes: existingBytes,
              totalBytes: existingBytes,
              speedBps: 0,
              status: 'done',
            });
            resolve();
            return;
          } catch (err) {
            reject(err);
            return;
          }
        }

        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`HTTP ${status} downloading ${label}`));
          return;
        }

        const isResumed = status === 206 && existingBytes > 0;
        const contentLen = parseInt(res.headers['content-length'] || '0', 10) || 0;
        const rangeHeader = res.headers['content-range'];
        let totalBytes = isResumed ? existingBytes + contentLen : contentLen;
        if (rangeHeader) {
          const m = rangeHeader.match(/\/(\d+)$/);
          if (m) totalBytes = parseInt(m[1], 10);
        }

        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        const fileStream = fs.createWriteStream(partPath, {
          flags: isResumed ? 'a' : 'w',
        });

        let receivedBytes = isResumed ? existingBytes : 0;
        let lastTime = Date.now();
        let lastBytes = receivedBytes;
        let speedBps = 0;

        const onAbort = () => {
          req.destroy();
          fileStream.close();
          // Keep .part on pause/cancel for model downloads so users can resume!
          if (kind !== 'model') {
            try {
              if (fs.existsSync(partPath)) fs.unlinkSync(partPath);
            } catch {
              // ignore
            }
          }
          onProgress({ id, label, kind, receivedBytes, totalBytes, speedBps: 0, status: 'cancelled' });
          reject(new Error('Cancelled'));
        };
        signal.addEventListener('abort', onAbort, { once: true });

        res.on('data', (chunk: Buffer) => {
          receivedBytes += chunk.length;
          const now = Date.now();
          if (now - lastTime >= 350) {
            speedBps = ((receivedBytes - lastBytes) / (now - lastTime)) * 1000;
            lastTime = now;
            lastBytes = receivedBytes;
            onProgress({ id, label, kind, receivedBytes, totalBytes, speedBps, status: 'downloading' });
          }
        });

        res.pipe(fileStream);

        fileStream.on('finish', () => {
          signal.removeEventListener('abort', onAbort);
          fileStream.close(() => {
            try {
              if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
              fs.renameSync(partPath, destPath);
              onProgress({
                id,
                label,
                kind,
                receivedBytes,
                totalBytes: totalBytes || receivedBytes,
                speedBps: 0,
                status: kind === 'model' ? 'done' : 'extracting',
              });
              resolve();
            } catch (err) {
              reject(err);
            }
          });
        });

        fileStream.on('error', (err) => {
          signal.removeEventListener('abort', onAbort);
          reject(err);
        });
      }
    );

    req.on('error', (err) => {
      if (signal.aborted) {
        reject(new Error('Cancelled'));
      } else {
        reject(err);
      }
    });
  });
}

export class ModelStore {
  private activeDownloads = new Map<string, AbortController>();

  constructor(private store: PersistenceStore) {}

  getCatalog(): ModelCatalogEntry[] {
    return MODEL_CATALOG;
  }

  getInstalled(): InstalledModel[] {
    return this.store.getInstalledModels();
  }

  async downloadCatalogModel(
    catalogId: string,
    onProgress: (p: DownloadProgress) => void
  ): Promise<InstalledModel> {
    const entry = MODEL_CATALOG.find((m) => m.id === catalogId);
    if (!entry) throw new Error(`Unknown model id: ${catalogId}`);

    if (this.activeDownloads.has(catalogId)) {
      throw new Error(`${entry.name} is already downloading.`);
    }

    const controller = new AbortController();
    this.activeDownloads.set(catalogId, controller);

    const destPath = path.join(getModelsDir(), entry.filename);
    const url = `https://huggingface.co/${entry.repo}/resolve/main/${entry.filename}?download=true`;

    try {
      await downloadFileWithProgress(
        url,
        destPath,
        catalogId,
        entry.name,
        'model',
        onProgress,
        controller.signal
      );

      const stat = fs.statSync(destPath);
      const installed: InstalledModel = {
        id: entry.id,
        name: entry.name,
        filePath: destPath,
        sizeBytes: stat.size,
        source: 'catalog',
        catalogId: entry.id,
        supportsThinking: entry.supportsThinking,
        quant: entry.quant,
        addedAt: Date.now(),
      };

      const existing = this.store.getInstalledModels().filter((m) => m.id !== installed.id);
      existing.unshift(installed);
      this.store.saveInstalledModels(existing);

      // Auto-assign model slots if empty
      const settings = this.store.getSettings();
      let changed = false;
      if (!settings.fastModelId && (entry.role === 'fast' || entry.role === 'hybrid' || entry.role === 'compact')) {
        settings.fastModelId = installed.id;
        changed = true;
      }
      if (!settings.thinkingModelId && entry.supportsThinking) {
        settings.thinkingModelId = installed.id;
        changed = true;
      }
      if (changed) this.store.saveSettings(settings);

      return installed;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg !== 'Cancelled') {
        onProgress({
          id: catalogId,
          label: entry.name,
          kind: 'model',
          receivedBytes: 0,
          totalBytes: 0,
          speedBps: 0,
          status: 'error',
          error: msg,
        });
      }
      throw err;
    } finally {
      this.activeDownloads.delete(catalogId);
    }
  }

  async downloadCustomHfModel(
    repoOrUrl: string,
    filenameInput: string,
    onProgress: (p: DownloadProgress) => void
  ): Promise<InstalledModel> {
    let url = '';
    let filename = '';
    const trimmed = repoOrUrl.trim();

    if (/^https?:\/\//i.test(trimmed)) {
      url = trimmed.replace('/blob/', '/resolve/');
      if (!url.includes('?')) url += '?download=true';
      const urlPath = new URL(url).pathname;
      filename = path.basename(urlPath);
    } else {
      filename = filenameInput.trim();
      if (!trimmed || !filename) {
        throw new Error('Provide either a full Hugging Face GGUF URL, or both repo (owner/repo) and filename.');
      }
      url = `https://huggingface.co/${trimmed}/resolve/main/${filename}?download=true`;
    }

    if (!filename.toLowerCase().endsWith('.gguf')) {
      throw new Error('Target file must end with .gguf');
    }

    const id = `hf-${crypto.createHash('md5').update(filename).digest('hex').slice(0, 8)}`;
    if (this.activeDownloads.has(id)) {
      throw new Error(`${filename} is already downloading.`);
    }

    const controller = new AbortController();
    this.activeDownloads.set(id, controller);
    const destPath = path.join(getModelsDir(), filename);
    const cleanName = filename.replace(/\.gguf$/i, '');
    const lower = cleanName.toLowerCase();
    const supportsThinking = lower.includes('think') || (lower.includes('qwen3') && !lower.includes('coder'));

    try {
      await downloadFileWithProgress(url, destPath, id, cleanName, 'model', onProgress, controller.signal);
      const stat = fs.statSync(destPath);
      const installed: InstalledModel = {
        id,
        name: cleanName,
        filePath: destPath,
        sizeBytes: stat.size,
        source: 'catalog',
        supportsThinking,
        addedAt: Date.now(),
      };
      const existing = this.store.getInstalledModels().filter((m) => m.filePath !== destPath);
      existing.unshift(installed);
      this.store.saveInstalledModels(existing);
      const settings = this.store.getSettings();
      if (!settings.fastModelId) {
        settings.fastModelId = installed.id;
        this.store.saveSettings(settings);
      }
      return installed;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg !== 'Cancelled') {
        onProgress({
          id,
          label: cleanName,
          kind: 'model',
          receivedBytes: 0,
          totalBytes: 0,
          speedBps: 0,
          status: 'error',
          error: msg,
        });
      }
      throw err;
    } finally {
      this.activeDownloads.delete(id);
    }
  }

  cancelDownload(id: string): void {
    const ctrl = this.activeDownloads.get(id);
    if (ctrl) {
      ctrl.abort();
      this.activeDownloads.delete(id);
    }
  }

  importLocalGguf(filePath: string): InstalledModel {
    const resolved = path.resolve(filePath);
    if (!fs.existsSync(resolved)) throw new Error(`File not found: ${resolved}`);
    const stat = fs.statSync(resolved);
    const base = path.basename(resolved, '.gguf');
    const lower = base.toLowerCase();
    const supportsThinking = lower.includes('think') || (lower.includes('qwen3') && !lower.includes('coder'));

    const model: InstalledModel = {
      id: `local-${crypto.createHash('md5').update(resolved).digest('hex').slice(0, 8)}`,
      name: base,
      filePath: resolved,
      sizeBytes: stat.size,
      source: 'local',
      supportsThinking,
      addedAt: Date.now(),
    };

    const existing = this.store.getInstalledModels().filter((m) => m.filePath !== resolved);
    existing.unshift(model);
    this.store.saveInstalledModels(existing);

    const settings = this.store.getSettings();
    let changed = false;
    if (!settings.fastModelId) {
      settings.fastModelId = model.id;
      changed = true;
    }
    if (!settings.thinkingModelId && supportsThinking) {
      settings.thinkingModelId = model.id;
      changed = true;
    }
    if (changed) this.store.saveSettings(settings);

    return model;
  }

  removeModel(modelId: string, deleteFile: boolean): InstalledModel[] {
    const list = this.store.getInstalledModels();
    const target = list.find((m) => m.id === modelId);
    if (target && deleteFile && target.source === 'catalog' && fs.existsSync(target.filePath)) {
      fs.unlinkSync(target.filePath);
    }
    const next = list.filter((m) => m.id !== modelId);
    this.store.saveInstalledModels(next);

    const settings = this.store.getSettings();
    let changed = false;
    if (settings.fastModelId === modelId) {
      settings.fastModelId = next[0]?.id ?? null;
      changed = true;
    }
    if (settings.thinkingModelId === modelId) {
      settings.thinkingModelId = next.find((m) => m.supportsThinking)?.id ?? null;
      changed = true;
    }
    if (changed) this.store.saveSettings(settings);
    return next;
  }
}
