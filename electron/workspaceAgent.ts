import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { createTwoFilesPatch } from 'diff';
import { FileDiffCheckpoint, FileEntry } from './types';

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'dist-electron',
  'out',
  'release',
  '__pycache__',
  '.next',
  '.venv',
  'venv',
  'engine',
  'models',
  'coverage',
]);

const MAX_READ_BYTES = 512 * 1024;
const MAX_SEARCH_FILE_BYTES = 256 * 1024;

export function resolveSafePath(projectPath: string, inputPath: string): {
  absPath: string;
  relPath: string;
} {
  const root = path.resolve(projectPath);
  const cleaned = inputPath.replace(/^@/, '').trim();
  const absPath = path.isAbsolute(cleaned) ? path.resolve(cleaned) : path.resolve(root, cleaned);
  const relative = path.relative(root, absPath);

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Access denied: "${inputPath}" is outside the active workspace folder.`);
  }
  return { absPath, relPath: (relative || '.').replace(/\\/g, '/') };
}

export function buildUnifiedDiff(relPath: string, before: string | null, after: string | null): {
  diffText: string;
  additions: number;
  deletions: number;
} {
  const oldStr = before ?? '';
  const newStr = after ?? '';
  const diffText = createTwoFilesPatch(
    before === null ? '/dev/null' : `a/${relPath}`,
    after === null ? '/dev/null' : `b/${relPath}`,
    oldStr,
    newStr,
    '',
    '',
    { context: 3 }
  );

  let additions = 0;
  let deletions = 0;
  for (const line of diffText.split('\n')) {
    if (line.startsWith('+') && !line.startsWith('+++')) additions++;
    else if (line.startsWith('-') && !line.startsWith('---')) deletions++;
  }
  return { diffText, additions, deletions };
}

export function listWorkspaceTree(
  projectPath: string,
  subDir = '.',
  maxDepth = 4,
  maxEntries = 250
): FileEntry[] {
  const { absPath } = resolveSafePath(projectPath, subDir);
  if (!fs.existsSync(absPath)) return [];

  let count = 0;

  const walk = (dir: string, depth: number): FileEntry[] => {
    if (depth > maxDepth || count >= maxEntries) return [];
    let dirents: fs.Dirent[];
    try {
      dirents = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return [];
    }

    dirents.sort((a, b) => {
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name);
    });

    const entries: FileEntry[] = [];
    for (const d of dirents) {
      if (count >= maxEntries) break;
      if (d.isDirectory() && IGNORED_DIRS.has(d.name)) continue;

      const full = path.join(dir, d.name);
      const rel = path.relative(projectPath, full).replace(/\\/g, '/');
      count++;

      if (d.isDirectory()) {
        entries.push({
          name: d.name,
          path: full,
          relativePath: rel,
          isDirectory: true,
          children: depth < maxDepth ? walk(full, depth + 1) : [],
        });
      } else {
        let size: number | undefined;
        try {
          size = fs.statSync(full).size;
        } catch {
          size = undefined;
        }
        entries.push({
          name: d.name,
          path: full,
          relativePath: rel,
          isDirectory: false,
          size,
        });
      }
    }
    return entries;
  };

  return walk(absPath, 1);
}

export function flattenWorkspaceFiles(projectPath: string, maxFiles = 300): string[] {
  const results: string[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 6 || results.length >= maxFiles) return;
    let dirents: fs.Dirent[];
    try {
      dirents = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const d of dirents) {
      if (results.length >= maxFiles) break;
      if (d.isDirectory() && IGNORED_DIRS.has(d.name)) continue;
      const full = path.join(dir, d.name);
      const rel = path.relative(projectPath, full).replace(/\\/g, '/');
      if (d.isDirectory()) {
        results.push(`${rel}/`);
        walk(full, depth + 1);
      } else {
        results.push(rel);
      }
    }
  };
  walk(path.resolve(projectPath), 0);
  return results;
}

export function readWorkspaceFile(
  projectPath: string,
  filePath: string,
  startLine?: number,
  endLine?: number
): { relativePath: string; content: string; totalLines: number; truncated: boolean } {
  const { absPath, relPath } = resolveSafePath(projectPath, filePath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`File not found: ${relPath}`);
  }
  const stat = fs.statSync(absPath);
  if (stat.isDirectory()) {
    throw new Error(`Path is a directory, not a file: ${relPath}`);
  }
  let truncated = false;
  let raw: string;
  if (stat.size > MAX_READ_BYTES) {
    const fd = fs.openSync(absPath, 'r');
    const buf = Buffer.alloc(MAX_READ_BYTES);
    fs.readSync(fd, buf, 0, MAX_READ_BYTES, 0);
    fs.closeSync(fd);
    raw = buf.toString('utf-8');
    truncated = true;
  } else {
    raw = fs.readFileSync(absPath, 'utf-8');
  }

  const lines = raw.split(/\r?\n/);
  const totalLines = lines.length;
  const s = Math.max(1, startLine ?? 1);
  const e = Math.min(totalLines, endLine ?? totalLines);
  const slice = lines.slice(s - 1, e).map((l, idx) => `${s + idx}: ${l}`);
  return {
    relativePath: relPath,
    content: slice.join('\n'),
    totalLines,
    truncated,
  };
}

export function readRawWorkspaceFile(projectPath: string, filePath: string): string {
  const { absPath, relPath } = resolveSafePath(projectPath, filePath);
  if (!fs.existsSync(absPath)) throw new Error(`File not found: ${relPath}`);
  return fs.readFileSync(absPath, 'utf-8');
}

export function saveRawWorkspaceFile(projectPath: string, filePath: string, content: string): void {
  const { absPath } = resolveSafePath(projectPath, filePath);
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, content, 'utf-8');
}

export function createNewWorkspaceFile(projectPath: string, filePath: string): string {
  const { absPath, relPath } = resolveSafePath(projectPath, filePath);
  if (fs.existsSync(absPath)) throw new Error(`Already exists: ${relPath}`);
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, '', 'utf-8');
  return relPath;
}

export function createNewWorkspaceFolder(projectPath: string, folderPath: string): string {
  const { absPath, relPath } = resolveSafePath(projectPath, folderPath);
  fs.mkdirSync(absPath, { recursive: true });
  return relPath;
}

export function getWorkspaceGitInfo(projectPath: string): Promise<{
  isRepo: boolean;
  branch: string;
  dirtyCount: number;
}> {
  return new Promise((resolve) => {
    execFile(
      'git',
      ['rev-parse', '--abbrev-ref', 'HEAD'],
      { cwd: projectPath, timeout: 3000, windowsHide: true },
      (err, stdout) => {
        if (err) {
          resolve({ isRepo: false, branch: '', dirtyCount: 0 });
          return;
        }
        const branch = stdout.trim() || 'HEAD';
        execFile(
          'git',
          ['status', '--porcelain'],
          { cwd: projectPath, timeout: 3000, windowsHide: true },
          (stErr, stOut) => {
            const dirtyCount = stErr
              ? 0
              : stOut
                  .split(/\r?\n/)
                  .filter((l) => l.trim().length > 0).length;
            resolve({ isRepo: true, branch, dirtyCount });
          }
        );
      }
    );
  });
}

export function searchWorkspaceText(
  projectPath: string,
  query: string,
  maxMatches = 60
): { matches: Array<{ file: string; line: number; text: string }>; truncated: boolean } {
  const q = query.trim().toLowerCase();
  if (!q) return { matches: [], truncated: false };
  const matches: Array<{ file: string; line: number; text: string }> = [];
  let truncated = false;

  const walk = (dir: string, depth: number) => {
    if (depth > 8 || truncated) return;
    let dirents: fs.Dirent[];
    try {
      dirents = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const d of dirents) {
      if (truncated) return;
      if (d.isDirectory() && IGNORED_DIRS.has(d.name)) continue;
      const full = path.join(dir, d.name);
      if (d.isDirectory()) {
        walk(full, depth + 1);
      } else {
        try {
          const stat = fs.statSync(full);
          if (stat.size > MAX_SEARCH_FILE_BYTES) continue;
          const buf = fs.readFileSync(full);
          if (buf.includes(0)) continue; // skip binary
          const text = buf.toString('utf-8');
          const lines = text.split(/\r?\n/);
          const rel = path.relative(projectPath, full).replace(/\\/g, '/');
          for (let i = 0; i < lines.length; i++) {
            if (lines[i].toLowerCase().includes(q)) {
              matches.push({ file: rel, line: i + 1, text: lines[i].slice(0, 220) });
              if (matches.length >= maxMatches) {
                truncated = true;
                return;
              }
            }
          }
        } catch {
          // ignore unreadable files
        }
      }
    }
  };

  walk(path.resolve(projectPath), 0);
  return { matches, truncated };
}

export function previewWriteFile(
  projectPath: string,
  filePath: string,
  content: string
): { relativePath: string; action: 'create' | 'edit'; diffText: string; additions: number; deletions: number } {
  const { absPath, relPath } = resolveSafePath(projectPath, filePath);
  const exists = fs.existsSync(absPath);
  const before = exists ? fs.readFileSync(absPath, 'utf-8') : null;
  const { diffText, additions, deletions } = buildUnifiedDiff(relPath, before, content);
  return { relativePath: relPath, action: exists ? 'edit' : 'create', diffText, additions, deletions };
}

export function previewEditFile(
  projectPath: string,
  filePath: string,
  target: string,
  replacement: string
): {
  relativePath: string;
  afterContent: string;
  diffText: string;
  additions: number;
  deletions: number;
} {
  const { absPath, relPath } = resolveSafePath(projectPath, filePath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`File not found: ${relPath}`);
  }
  const before = fs.readFileSync(absPath, 'utf-8');
  if (!before.includes(target)) {
    throw new Error(`Target snippet not found in ${relPath}. Read the file first and match exact whitespace.`);
  }
  const afterContent = before.replace(target, replacement);
  const { diffText, additions, deletions } = buildUnifiedDiff(relPath, before, afterContent);
  return { relativePath: relPath, afterContent, diffText, additions, deletions };
}

export function applyWriteFile(
  projectPath: string,
  filePath: string,
  content: string,
  conversationId: string,
  toolCallId: string
): FileDiffCheckpoint {
  const { absPath, relPath } = resolveSafePath(projectPath, filePath);
  const exists = fs.existsSync(absPath);
  const beforeContent = exists ? fs.readFileSync(absPath, 'utf-8') : null;
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, content, 'utf-8');

  const { diffText, additions, deletions } = buildUnifiedDiff(relPath, beforeContent, content);
  return {
    id: crypto.randomUUID(),
    conversationId,
    toolCallId,
    filePath: absPath,
    relativePath: relPath,
    action: exists ? 'edit' : 'create',
    beforeContent,
    afterContent: content,
    diffText,
    additions,
    deletions,
    reverted: false,
    timestamp: Date.now(),
  };
}

export function applyEditFile(
  projectPath: string,
  filePath: string,
  target: string,
  replacement: string,
  conversationId: string,
  toolCallId: string
): FileDiffCheckpoint {
  const { absPath, relPath } = resolveSafePath(projectPath, filePath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`File not found: ${relPath}`);
  }
  const beforeContent = fs.readFileSync(absPath, 'utf-8');
  if (!beforeContent.includes(target)) {
    throw new Error(`Target snippet not found in ${relPath}.`);
  }
  const afterContent = beforeContent.replace(target, replacement);
  fs.writeFileSync(absPath, afterContent, 'utf-8');
  const { diffText, additions, deletions } = buildUnifiedDiff(relPath, beforeContent, afterContent);
  return {
    id: crypto.randomUUID(),
    conversationId,
    toolCallId,
    filePath: absPath,
    relativePath: relPath,
    action: 'edit',
    beforeContent,
    afterContent,
    diffText,
    additions,
    deletions,
    reverted: false,
    timestamp: Date.now(),
  };
}

export function applyCreateFolder(
  projectPath: string,
  folderPath: string,
  conversationId: string,
  toolCallId: string
): FileDiffCheckpoint {
  const { absPath, relPath } = resolveSafePath(projectPath, folderPath);
  const existed = fs.existsSync(absPath);
  fs.mkdirSync(absPath, { recursive: true });
  return {
    id: crypto.randomUUID(),
    conversationId,
    toolCallId,
    filePath: absPath,
    relativePath: relPath,
    action: 'mkdir',
    beforeContent: existed ? '' : null,
    afterContent: '',
    diffText: existed ? `Folder already existed: ${relPath}` : `+ mkdir ${relPath}`,
    additions: existed ? 0 : 1,
    deletions: 0,
    reverted: false,
    timestamp: Date.now(),
  };
}

export function applyDeleteFile(
  projectPath: string,
  filePath: string,
  conversationId: string,
  toolCallId: string
): FileDiffCheckpoint {
  const { absPath, relPath } = resolveSafePath(projectPath, filePath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`File not found: ${relPath}`);
  }
  const stat = fs.statSync(absPath);
  if (stat.isDirectory()) {
    throw new Error(`Refusing to delete directory recursively: ${relPath}. Delete individual files instead.`);
  }
  const beforeContent = fs.readFileSync(absPath, 'utf-8');
  fs.unlinkSync(absPath);
  const { diffText, additions, deletions } = buildUnifiedDiff(relPath, beforeContent, null);
  return {
    id: crypto.randomUUID(),
    conversationId,
    toolCallId,
    filePath: absPath,
    relativePath: relPath,
    action: 'delete',
    beforeContent,
    afterContent: null,
    diffText,
    additions,
    deletions,
    reverted: false,
    timestamp: Date.now(),
  };
}

export function revertCheckpoint(checkpoint: FileDiffCheckpoint): void {
  if (checkpoint.action === 'create') {
    if (fs.existsSync(checkpoint.filePath)) {
      fs.unlinkSync(checkpoint.filePath);
    }
  } else if (checkpoint.action === 'edit' || checkpoint.action === 'delete') {
    if (checkpoint.beforeContent !== null) {
      fs.mkdirSync(path.dirname(checkpoint.filePath), { recursive: true });
      fs.writeFileSync(checkpoint.filePath, checkpoint.beforeContent, 'utf-8');
    }
  } else if (checkpoint.action === 'mkdir') {
    if (checkpoint.beforeContent === null && fs.existsSync(checkpoint.filePath)) {
      const entries = fs.readdirSync(checkpoint.filePath);
      if (entries.length === 0) {
        fs.rmdirSync(checkpoint.filePath);
      }
    }
  }
}
