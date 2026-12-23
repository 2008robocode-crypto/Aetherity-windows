import fs from 'fs';
import os from 'os';
import path from 'path';
import https from 'https';
import http from 'http';
import { execFile, spawn, ChildProcess } from 'child_process';
import { app } from 'electron';
import { AppSettings, DownloadProgress, EngineStatus, HardwareInfo } from './types';
import { downloadFileWithProgress } from './modelStore';

function getEngineDir(): string {
  const dir = path.join(app.getPath('userData'), 'engine');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function findExecutableRecursive(dir: string, targetName: string): string | null {
  if (!fs.existsSync(dir)) return null;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isFile() && e.name.toLowerCase() === targetName.toLowerCase()) {
      return full;
    }
  }
  for (const e of entries) {
    if (e.isDirectory()) {
      const found = findExecutableRecursive(path.join(dir, e.name), targetName);
      if (found) return found;
    }
  }
  return null;
}

function fetchJson(url: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': 'Aetherity-Desktop/0.1',
          Accept: 'application/vnd.github+json',
        },
      },
      (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          fetchJson(res.headers.location).then(resolve).catch(reject);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`GitHub API returned HTTP ${res.statusCode}`));
          return;
        }
        let body = '';
        res.on('data', (chunk) => (body += chunk.toString('utf-8')));
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('error', reject);
  });
}

function pingHealth(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(
      { host: '127.0.0.1', port, path: '/health', timeout: 1500 },
      (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      }
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

export class EngineManager {
  private proc: ChildProcess | null = null;
  private activeModelId: string | null = null;
  private activeModelName: string | null = null;
  private loading = false;
  private running = false;
  private port = 18421;
  private lastError: string | null = null;
  private logs: string[] = [];
  private installAbort: AbortController | null = null;
  private customExecutablePath: string | null = null;
  private onStatusChange?: (status: EngineStatus) => void;

  setCustomExecutablePath(exePath: string | null): void {
    this.customExecutablePath = exePath && exePath.trim() ? path.resolve(exePath.trim()) : null;
    this.emitStatus();
  }

  getEngineFolder(): string {
    const exe = this.getExecutablePath();
    return exe ? path.dirname(exe) : getEngineDir();
  }

  setStatusListener(listener: (status: EngineStatus) => void): void {
    this.onStatusChange = listener;
  }

  private emitStatus(): void {
    this.onStatusChange?.(this.getStatus());
  }

  private pushLog(line: string): void {
    const trimmed = line.trim();
    if (!trimmed) return;
    this.logs.push(trimmed);
    if (this.logs.length > 160) {
      this.logs = this.logs.slice(-160);
    }
    this.emitStatus();
  }

  getExecutablePath(): string | null {
    // 0. User-selected custom llama-server.exe
    if (this.customExecutablePath && fs.existsSync(this.customExecutablePath)) {
      return this.customExecutablePath;
    }

    // 1. User-downloaded standalone engine
    const userFound = findExecutableRecursive(getEngineDir(), 'llama-server.exe');
    if (userFound) return userFound;

    // 2. Packaged resources/engine (if shipped bundled)
    const resourcesPath = process.resourcesPath ? path.join(process.resourcesPath, 'engine') : '';
    if (resourcesPath) {
      const bundled = findExecutableRecursive(resourcesPath, 'llama-server.exe');
      if (bundled) return bundled;
    }

    // 3. Dev workspace engine/ folder
    const devDir = path.join(app.getAppPath(), 'engine');
    return findExecutableRecursive(devDir, 'llama-server.exe');
  }

  getHardwareInfo(): HardwareInfo {
    const cpus = os.cpus();
    return {
      cpuName: cpus[0]?.model?.trim() || 'Unknown CPU',
      totalRamGB: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
      freeRamGB: Math.round((os.freemem() / 1024 ** 3) * 10) / 10,
      platform: `${os.platform()} ${os.release()}`,
    };
  }

  getStatus(): EngineStatus {
    const exe = this.getExecutablePath();
    return {
      installed: Boolean(exe),
      executablePath: exe,
      running: this.running,
      loading: this.loading,
      port: this.port,
      activeModelId: this.activeModelId,
      activeModelName: this.activeModelName,
      pid: this.proc?.pid ?? null,
      lastError: this.lastError,
      logs: this.logs.slice(-80),
      hardware: this.getHardwareInfo(),
    };
  }

  async installVulkanEngine(onProgress: (p: DownloadProgress) => void): Promise<string> {
    if (this.installAbort) {
      throw new Error('Engine installation is already in progress.');
    }

    this.lastError = null;
    this.installAbort = new AbortController();
    const id = 'llama-cpp-vulkan';

    try {
      this.pushLog('Checking latest ggml-org/llama.cpp Windows Vulkan release...');
      const releases = (await fetchJson(
        'https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=25'
      )) as Array<{
        tag_name?: string;
        assets?: Array<{ name: string; browser_download_url: string; size?: number }>;
      }>;

      const list = Array.isArray(releases) ? releases : [];
      let release: { tag_name?: string } | undefined;
      let vulkanAsset: { name: string; browser_download_url: string; size?: number } | undefined;

      for (const rel of list) {
        const match = (rel.assets ?? []).find(
          (a) => a.name.toLowerCase().includes('win-vulkan-x64') && a.name.toLowerCase().endsWith('.zip')
        );
        if (match) {
          release = rel;
          vulkanAsset = match;
          break;
        }
      }

      if (!vulkanAsset || !release) {
        throw new Error(
          'Could not find a win-vulkan-x64.zip asset in the last 25 llama.cpp GitHub releases.'
        );
      }

      const engineDir = getEngineDir();
      const zipPath = path.join(engineDir, vulkanAsset.name);
      this.pushLog(`Downloading ${vulkanAsset.name} (${release.tag_name ?? 'latest'})...`);

      await downloadFileWithProgress(
        vulkanAsset.browser_download_url,
        zipPath,
        id,
        `llama.cpp Vulkan (${release.tag_name ?? 'latest'})`,
        'engine',
        onProgress,
        this.installAbort.signal
      );

      onProgress({
        id,
        label: `Extracting ${vulkanAsset.name}...`,
        kind: 'engine',
        receivedBytes: vulkanAsset.size ?? 0,
        totalBytes: vulkanAsset.size ?? 0,
        speedBps: 0,
        status: 'extracting',
      });
      this.pushLog(`Extracting ${vulkanAsset.name}...`);

      await new Promise<void>((resolve, reject) => {
        execFile('tar.exe', ['-xf', zipPath, '-C', engineDir], (err) => {
          if (!err) {
            resolve();
            return;
          }
          // Fallback to PowerShell Expand-Archive
          execFile(
            'powershell.exe',
            [
              '-NoProfile',
              '-Command',
              `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${engineDir.replace(/'/g, "''")}' -Force`,
            ],
            (psErr) => {
              if (psErr) reject(psErr);
              else resolve();
            }
          );
        });
      });

      try {
        fs.unlinkSync(zipPath);
      } catch {
        // ignore cleanup errors
      }

      const exe = this.getExecutablePath();
      if (!exe) {
        throw new Error('Extraction completed, but llama-server.exe was not found.');
      }

      this.pushLog(`Engine ready: ${exe}`);
      onProgress({
        id,
        label: 'llama.cpp Vulkan engine installed',
        kind: 'engine',
        receivedBytes: 1,
        totalBytes: 1,
        speedBps: 0,
        status: 'done',
      });
      this.emitStatus();
      return exe;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.lastError = msg;
      this.pushLog(`Engine install error: ${msg}`);
      if (msg !== 'Cancelled') {
        onProgress({
          id,
          label: 'llama.cpp Vulkan engine',
          kind: 'engine',
          receivedBytes: 0,
          totalBytes: 0,
          speedBps: 0,
          status: 'error',
          error: msg,
        });
      }
      this.emitStatus();
      throw err;
    } finally {
      this.installAbort = null;
    }
  }

  cancelInstall(): void {
    this.installAbort?.abort();
  }

  async startModel(
    modelPath: string,
    modelId: string,
    modelName: string,
    settings: AppSettings
  ): Promise<void> {
    if (this.running && this.activeModelId === modelId && this.port === settings.enginePort) {
      return;
    }

    const exe = this.getExecutablePath();
    if (!exe) {
      throw new Error(
        'Standalone llama.cpp Vulkan engine is not installed yet. Go to Settings → Models and click "Install Vulkan Engine".'
      );
    }
    if (!fs.existsSync(modelPath)) {
      throw new Error(`Model file not found: ${modelPath}`);
    }

    await this.stop();

    this.port = settings.enginePort || 18421;
    this.activeModelId = modelId;
    this.activeModelName = modelName;
    this.loading = true;
    this.running = false;
    this.lastError = null;
    this.logs = [];
    this.emitStatus();

    const args = [
      '-m',
      modelPath,
      '--host',
      '127.0.0.1',
      '--port',
      String(this.port),
      '-ngl',
      String(settings.gpuLayers ?? 99),
      '-c',
      String(settings.contextSize || 16384),
      '--jinja',
      '--cache-type-k',
      settings.kvCacheQuant || 'q8_0',
      '--cache-type-v',
      settings.kvCacheQuant || 'q8_0',
    ];

    if (settings.flashAttn) {
      args.push('-fa', 'on');
    }
    if (settings.extraServerFlags?.trim()) {
      args.push(...settings.extraServerFlags.trim().split(/\s+/));
    }

    this.pushLog(`Spawning llama-server on 127.0.0.1:${this.port} with ${modelName}...`);

    const proc = spawn(exe, args, {
      cwd: path.dirname(exe),
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    this.proc = proc;

    proc.stdout?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf-8');
      for (const line of text.split(/\r?\n/)) {
        if (line.trim()) this.pushLog(line);
      }
    });

    proc.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf-8');
      for (const line of text.split(/\r?\n/)) {
        if (line.trim()) this.pushLog(line);
      }
    });

    let exitedEarly = false;
    proc.on('exit', (code) => {
      exitedEarly = true;
      if (this.proc === proc) {
        this.proc = null;
        this.running = false;
        this.loading = false;
        if (code !== 0 && code !== null && !this.lastError) {
          this.lastError = `llama-server exited with code ${code}`;
        }
        this.pushLog(`llama-server stopped (code ${code ?? 'killed'})`);
        this.emitStatus();
      }
    });

    proc.on('error', (err) => {
      exitedEarly = true;
      this.lastError = err.message;
      this.loading = false;
      this.running = false;
      this.pushLog(`Failed to spawn llama-server: ${err.message}`);
      this.emitStatus();
    });

    // Wait for /health readiness (up to 180s for large 18GB+ GGUF loads)
    const deadline = Date.now() + 180_000;
    while (Date.now() < deadline) {
      if (exitedEarly || this.proc !== proc) {
        throw new Error(this.lastError || 'llama-server exited before becoming ready.');
      }
      const healthy = await pingHealth(this.port);
      if (healthy) {
        this.running = true;
        this.loading = false;
        this.pushLog(`Ready: ${modelName} serving on http://127.0.0.1:${this.port}`);
        this.emitStatus();
        return;
      }
      await new Promise((r) => setTimeout(r, 600));
    }

    await this.stop();
    throw new Error('Timed out waiting for llama-server to load the model.');
  }

  async stop(): Promise<void> {
    const proc = this.proc;
    this.proc = null;
    this.running = false;
    this.loading = false;
    this.activeModelId = null;
    this.activeModelName = null;

    if (!proc || !proc.pid) {
      this.emitStatus();
      return;
    }

    await new Promise<void>((resolve) => {
      const done = () => resolve();
      proc.once('exit', done);
      if (process.platform === 'win32') {
        execFile('taskkill', ['/pid', String(proc.pid), '/T', '/F'], () => done());
      } else {
        proc.kill('SIGTERM');
      }
      setTimeout(done, 2000);
    });

    this.emitStatus();
  }
}
