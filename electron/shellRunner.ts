import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import { execFile, spawn } from 'child_process';
import { CommandResult, SshHost } from './types';

const MAX_OUTPUT_CHARS = 24_000;

function trimOutput(str: string): string {
  if (str.length <= MAX_OUTPUT_CHARS) return str;
  const half = Math.floor(MAX_OUTPUT_CHARS / 2);
  return `${str.slice(0, half)}\n\n... [truncated ${str.length - MAX_OUTPUT_CHARS} chars] ...\n\n${str.slice(-half)}`;
}

export function runLocalCommand(
  command: string,
  cwd: string | null,
  timeoutMs = 60_000
): Promise<CommandResult> {
  const started = Date.now();
  return new Promise((resolve) => {
    const workDir = cwd && fs.existsSync(cwd) ? cwd : os.homedir();
    const proc = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', command],
      {
        cwd: workDir,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const timer = setTimeout(() => {
      timedOut = true;
      if (proc.pid) {
        execFile('taskkill', ['/pid', String(proc.pid), '/T', '/F'], () => {});
      }
    }, timeoutMs);

    proc.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf-8');
    });
    proc.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf-8');
    });

    const finish = (exitCode: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        exitCode,
        stdout: trimOutput(stdout.trim()),
        stderr: trimOutput(stderr.trim()),
        durationMs: Date.now() - started,
        timedOut,
      });
    };

    proc.on('close', (code) => finish(code));
    proc.on('error', (err) => {
      stderr += err.message;
      finish(1);
    });
  });
}

export function runSshCommand(
  host: SshHost,
  command: string,
  timeoutMs = 60_000
): Promise<CommandResult> {
  const started = Date.now();
  return new Promise((resolve) => {
    const args = [
      '-o',
      'BatchMode=yes',
      '-o',
      'ConnectTimeout=10',
      '-o',
      'StrictHostKeyChecking=accept-new',
      '-p',
      String(host.port || 22),
    ];

    if (host.keyPath && host.keyPath.trim()) {
      args.push('-i', host.keyPath.trim());
    }

    const destination = host.username?.trim()
      ? `${host.username.trim()}@${host.host.trim()}`
      : host.host.trim();

    args.push(destination, command);

    const proc = spawn('ssh.exe', args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const timer = setTimeout(() => {
      timedOut = true;
      if (proc.pid) {
        execFile('taskkill', ['/pid', String(proc.pid), '/T', '/F'], () => {});
      }
    }, timeoutMs);

    proc.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf-8');
    });
    proc.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf-8');
    });

    const finish = (exitCode: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        exitCode,
        stdout: trimOutput(stdout.trim()),
        stderr: trimOutput(stderr.trim()),
        durationMs: Date.now() - started,
        timedOut,
      });
    };

    proc.on('close', (code) => finish(code));
    proc.on('error', (err) => {
      stderr += `SSH error: ${err.message}`;
      finish(1);
    });
  });
}

export function importSshConfigHosts(): SshHost[] {
  const configPath = path.join(os.homedir(), '.ssh', 'config');
  if (!fs.existsSync(configPath)) return [];
  const raw = fs.readFileSync(configPath, 'utf-8');
  const lines = raw.split(/\r?\n/);

  const hosts: SshHost[] = [];
  let current: Partial<SshHost> | null = null;

  const flush = () => {
    if (current && current.label && current.label !== '*') {
      hosts.push({
        id: `ssh-${crypto.createHash('md5').update(current.label).digest('hex').slice(0, 8)}`,
        label: current.label,
        host: current.host || current.label,
        port: current.port || 22,
        username: current.username || '',
        keyPath: current.keyPath || '',
      });
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = line.match(/^(\S+)\s+(.+)$/);
    if (!match) continue;
    const key = match[1].toLowerCase();
    const val = match[2].trim();

    if (key === 'host') {
      flush();
      const firstAlias = val.split(/\s+/)[0];
      current = firstAlias.includes('*') || firstAlias.includes('?') ? null : { label: firstAlias };
    } else if (current) {
      if (key === 'hostname') current.host = val;
      else if (key === 'user') current.username = val;
      else if (key === 'port') current.port = parseInt(val, 10) || 22;
      else if (key === 'identityfile') {
        current.keyPath = val.replace(/^~/, os.homedir()).replace(/^"(.*)"$/, '$1');
      }
    }
  }
  flush();
  return hosts;
}

export function checkUrlAllowed(
  urlStr: string,
  allowedUrls: string[],
  deniedUrls: string[],
  allowAll: boolean
): { ok: boolean; reason?: string } {
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return { ok: false, reason: `Invalid URL: ${urlStr}` };
  }

  if (parsed.protocol === 'file:') {
    return { ok: true };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: `Only http://, https://, and local file:// URLs are allowed by Browser Subagent.` };
  }

  const host = parsed.hostname.toLowerCase();
  const full = parsed.href.toLowerCase();

  for (const rawRule of deniedUrls) {
    const rule = rawRule.trim().toLowerCase();
    if (!rule) continue;
    if (host === rule || host.endsWith(`.${rule}`) || full.includes(rule)) {
      return { ok: false, reason: `Blocked by denied URL rule: "${rawRule}"` };
    }
  }

  if (allowAll) return { ok: true };

  for (const rawRule of allowedUrls) {
    const rule = rawRule.trim().toLowerCase();
    if (!rule) continue;
    if (rule === '*' || host === rule || host.endsWith(`.${rule}`) || full.startsWith(rule)) {
      return { ok: true };
    }
  }

  return {
    ok: false,
    reason: `Blocked: "${host}" is not in Allowed URLs. Add it or enable "Allow all sites" in Settings → Browser.`,
  };
}
