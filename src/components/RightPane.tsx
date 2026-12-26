import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Cpu,
  ExternalLink,
  FileCode2,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  GitBranch,
  GitCompareArrows,
  Globe,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Square,
  TerminalSquare,
  Trash2,
  X,
} from 'lucide-react';
import {
  EngineStatus,
  FileDiffCheckpoint,
  FileEntry,
  InstalledModel,
  RightPaneTab,
  TerminalEntry,
} from '../types';
import { DiffViewer } from './DiffViewer';
import { BrowserPane, BrowserPaneHandle } from './BrowserPane';

interface RightPaneProps {
  tab: RightPaneTab;
  onTabChange: (tab: RightPaneTab) => void;
  projectPath: string | null;
  tree: FileEntry[];
  onRefreshTree: () => void;
  onPickProject: () => void;
  checkpoints: FileDiffCheckpoint[];
  onRevertCheckpoint: (checkpointId: string) => void;
  onRevertAllCheckpoints: () => void;
  terminalEntries: TerminalEntry[];
  onRunCommand: (command: string) => Promise<void>;
  onClearTerminal: () => void;
  browserRef: React.RefObject<BrowserPaneHandle>;
  engineStatus: EngineStatus | null;
  installedModels: InstalledModel[];
  fastModelId: string | null;
  onStartEngine: (modelId: string) => void;
  onStopEngine: () => void;
  onOpenModels: () => void;
  requestedFile?: string | null;
  onClearRequestedFile?: () => void;
}

const TreeNode: React.FC<{
  entry: FileEntry;
  depth: number;
  selectedPath: string | null;
  onSelect: (entry: FileEntry) => void;
}> = ({ entry, depth, selectedPath, onSelect }) => {
  const [expanded, setExpanded] = useState(depth < 1);

  if (entry.isDirectory) {
    return (
      <div>
        <button
          onClick={() => setExpanded((v) => !v)}
          style={{ paddingLeft: `${8 + depth * 12}px` }}
          className="flex h-6 w-full items-center gap-1.5 rounded-md pr-2 text-left text-[12px] text-zinc-300 transition hover:bg-white/[0.06]"
        >
          {expanded ? (
            <ChevronDown size={11} className="shrink-0 text-zinc-500" />
          ) : (
            <ChevronRight size={11} className="shrink-0 text-zinc-500" />
          )}
          <Folder size={12.5} className="shrink-0 text-zinc-400" />
          <span className="truncate">{entry.name}</span>
        </button>
        {expanded &&
          entry.children?.map((child) => (
            <TreeNode
              key={child.path}
              entry={child}
              depth={depth + 1}
              selectedPath={selectedPath}
              onSelect={onSelect}
            />
          ))}
      </div>
    );
  }

  return (
    <button
      onClick={() => onSelect(entry)}
      style={{ paddingLeft: `${22 + depth * 12}px` }}
      className={`flex h-6 w-full items-center gap-1.5 rounded-md pr-2 text-left text-[12px] transition ${
        selectedPath === entry.relativePath
          ? 'bg-white/[0.12] text-white'
          : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200'
      }`}
    >
      <FileCode2 size={12} className="shrink-0 text-zinc-500" />
      <span className="truncate">{entry.name}</span>
    </button>
  );
};

export const RightPane: React.FC<RightPaneProps> = ({
  tab,
  onTabChange,
  projectPath,
  tree,
  onRefreshTree,
  onPickProject,
  checkpoints,
  onRevertCheckpoint,
  onRevertAllCheckpoints,
  terminalEntries,
  onRunCommand,
  onClearTerminal,
  browserRef,
  engineStatus,
  installedModels,
  fastModelId,
  onStartEngine,
  onStopEngine,
  onOpenModels,
  requestedFile,
  onClearRequestedFile,
}) => {
  const [previewFile, setPreviewFile] = useState<{
    relPath: string;
    absPath: string;
    content: string;
    savedContent: string;
  } | null>(null);
  const [savingFile, setSavingFile] = useState(false);
  const [createMode, setCreateMode] = useState<'file' | 'folder' | null>(null);
  const [createPath, setCreatePath] = useState('');
  const [gitInfo, setGitInfo] = useState<{ isRepo: boolean; branch: string; dirtyCount: number } | null>(null);
  const [expandedCp, setExpandedCp] = useState<string | null>(null);
  const [cmdInput, setCmdInput] = useState('');
  const [runningCmd, setRunningCmd] = useState(false);
  const termEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!projectPath) {
      setGitInfo(null);
      return;
    }
    window.aetherity.workspace
      .gitInfo(projectPath)
      .then(setGitInfo)
      .catch(() => setGitInfo(null));
  }, [projectPath, tree]);

  useEffect(() => {
    if (!requestedFile || !projectPath) return;
    window.aetherity.workspace
      .readFile(projectPath, requestedFile)
      .then((content) =>
        setPreviewFile({ relPath: requestedFile, absPath: requestedFile, content, savedContent: content })
      )
      .catch(() =>
        setPreviewFile({
          relPath: requestedFile,
          absPath: requestedFile,
          content: '(Unable to preview file)',
          savedContent: '(Unable to preview file)',
        })
      )
      .finally(() => onClearRequestedFile?.());
  }, [requestedFile, projectPath, onClearRequestedFile]);

  const savePreviewFile = async () => {
    if (!projectPath || !previewFile || savingFile) return;
    setSavingFile(true);
    try {
      await window.aetherity.workspace.saveFile(projectPath, previewFile.relPath, previewFile.content);
      setPreviewFile((prev) => (prev ? { ...prev, savedContent: prev.content } : null));
      onRefreshTree();
    } finally {
      setSavingFile(false);
    }
  };

  const submitCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectPath || !createMode || !createPath.trim()) return;
    try {
      if (createMode === 'file') {
        const rel = await window.aetherity.workspace.createFile(projectPath, createPath.trim());
        setPreviewFile({ relPath: rel, absPath: rel, content: '', savedContent: '' });
      } else {
        await window.aetherity.workspace.createFolder(projectPath, createPath.trim());
      }
      setCreateMode(null);
      setCreatePath('');
      onRefreshTree();
    } catch {
      setCreateMode(null);
    }
  };

  useEffect(() => {
    if (tab === 'terminal') {
      termEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [terminalEntries, tab]);

  const openFile = async (entry: FileEntry) => {
    if (!projectPath || entry.isDirectory) return;
    try {
      const content = await window.aetherity.workspace.readFile(projectPath, entry.relativePath);
      setPreviewFile({ relPath: entry.relativePath, absPath: entry.path, content, savedContent: content });
    } catch {
      setPreviewFile({
        relPath: entry.relativePath,
        absPath: entry.path,
        content: '(Unable to preview file)',
        savedContent: '(Unable to preview file)',
      });
    }
  };

  const submitCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cmdInput.trim();
    if (!trimmed || runningCmd) return;
    setCmdInput('');
    setRunningCmd(true);
    try {
      await onRunCommand(trimmed);
    } finally {
      setRunningCmd(false);
    }
  };

  const activeCount = checkpoints.filter((c) => !c.reverted).length;

  return (
    <aside className="glass-panel flex w-[380px] shrink-0 flex-col overflow-hidden rounded-2xl">
      {/* Compact 5-tab Liquid Glass header */}
      <div className="flex h-10 shrink-0 items-center gap-0.5 border-b border-white/[0.08] px-1.5">
        {(
          [
            { id: 'files', label: 'Files', icon: FolderOpen },
            { id: 'changes', label: activeCount ? `Diff (${activeCount})` : 'Diff', icon: GitCompareArrows },
            { id: 'terminal', label: 'Term', icon: TerminalSquare },
            { id: 'browser', label: 'Web', icon: Globe },
            { id: 'engine', label: 'Engine', icon: Cpu },
          ] as Array<{ id: RightPaneTab; label: string; icon: React.FC<{ size?: number }> }>
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => onTabChange(id)}
            className={`flex h-7 flex-1 items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-medium transition ${
              tab === id
                ? 'bg-white/[0.12] text-white'
                : 'text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-300'
            }`}
          >
            <Icon size={12} />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        {/* Keep BrowserPane mounted so active webpage persists across tab switches */}
        <BrowserPane ref={browserRef} visible={tab === 'browser'} />

        {tab === 'files' && (
          <>
            {!projectPath ? (
              <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
                <FolderOpen size={24} className="mb-2 text-zinc-600" />
                <p className="text-[12.5px] text-zinc-300">No project open</p>
                <p className="mt-1 text-[11.5px] text-zinc-500">
                  Open a folder so Aetherity can read, edit, and diff files directly.
                </p>
                <button
                  onClick={onPickProject}
                  className="glass-pill mt-3 rounded-full px-3.5 py-1.5 text-[12px] text-white hover:bg-white/[0.16]"
                >
                  Open Folder
                </button>
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex items-center justify-between gap-1 border-b border-white/[0.06] px-2.5 py-1.5 text-[11px]">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-medium text-zinc-300" title={projectPath}>
                      {projectPath.split(/[/\\]/).filter(Boolean).pop()}
                    </span>
                    {gitInfo?.isRepo && (
                      <span
                        title={`${gitInfo.branch} (${gitInfo.dirtyCount} uncommitted)`}
                        className="inline-flex shrink-0 items-center gap-1 rounded bg-white/[0.07] px-1.5 py-[1px] font-mono text-[9.5px] text-zinc-300"
                      >
                        <GitBranch size={9.5} />
                        {gitInfo.branch}
                        {gitInfo.dirtyCount > 0 ? `*${gitInfo.dirtyCount}` : ''}
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      onClick={() => {
                        setCreateMode('file');
                        setCreatePath('');
                      }}
                      title="New file"
                      className="rounded p-1 text-zinc-500 hover:bg-white/[0.08] hover:text-white"
                    >
                      <FilePlus2 size={11.5} />
                    </button>
                    <button
                      onClick={() => {
                        setCreateMode('folder');
                        setCreatePath('');
                      }}
                      title="New folder"
                      className="rounded p-1 text-zinc-500 hover:bg-white/[0.08] hover:text-white"
                    >
                      <FolderPlus size={11.5} />
                    </button>
                    <button
                      onClick={onRefreshTree}
                      title="Refresh files"
                      className="rounded p-1 text-zinc-500 hover:bg-white/[0.08] hover:text-white"
                    >
                      <RefreshCw size={11.5} />
                    </button>
                    <button
                      onClick={() => window.aetherity.workspace.reveal(projectPath)}
                      title="Reveal in Explorer"
                      className="rounded p-1 text-zinc-500 hover:bg-white/[0.08] hover:text-white"
                    >
                      <ExternalLink size={11.5} />
                    </button>
                  </div>
                </div>

                {createMode && (
                  <form
                    onSubmit={submitCreateItem}
                    className="flex items-center gap-1.5 border-b border-white/[0.07] bg-black/35 px-2.5 py-1.5"
                  >
                    <input
                      autoFocus
                      value={createPath}
                      onChange={(e) => setCreatePath(e.target.value)}
                      placeholder={createMode === 'file' ? 'src/newFile.ts' : 'src/newFolder'}
                      className="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded bg-white px-2 py-0.5 text-[10px] font-medium text-zinc-950"
                    >
                      Create
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateMode(null)}
                      className="text-zinc-500 hover:text-white"
                    >
                      <X size={12} />
                    </button>
                  </form>
                )}

                <div className={`overflow-y-auto p-1.5 ${previewFile ? 'h-[40%] border-b border-white/[0.08]' : 'flex-1'}`}>
                  {tree.map((entry) => (
                    <TreeNode
                      key={entry.path}
                      entry={entry}
                      depth={0}
                      selectedPath={previewFile?.relPath ?? null}
                      onSelect={openFile}
                    />
                  ))}
                </div>

                {previewFile && (() => {
                  const isDirty = previewFile.content !== previewFile.savedContent;
                  return (
                    <div className="flex min-h-0 flex-1 flex-col bg-black/40">
                      <div className="flex items-center justify-between gap-1.5 border-b border-white/[0.07] px-2.5 py-1.5 text-[11px]">
                        <span className="truncate font-mono text-zinc-200">
                          {previewFile.relPath}
                          {isDirty ? ' •' : ''}
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
                          {isDirty && (
                            <button
                              onClick={savePreviewFile}
                              disabled={savingFile}
                              title="Save file (Ctrl+S)"
                              className="flex items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-zinc-950 hover:bg-zinc-200"
                            >
                              <Save size={10} />
                              {savingFile ? '...' : 'Save'}
                            </button>
                          )}
                          <button
                            onClick={() => setPreviewFile(null)}
                            className="rounded p-0.5 text-zinc-500 hover:bg-white/[0.08] hover:text-white"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      </div>
                      <textarea
                        spellCheck={false}
                        value={previewFile.content}
                        onChange={(e) =>
                          setPreviewFile((prev) => (prev ? { ...prev, content: e.target.value } : null))
                        }
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                            e.preventDefault();
                            savePreviewFile();
                          }
                        }}
                        className="flex-1 resize-none bg-transparent p-2.5 font-mono text-[11px] leading-relaxed text-zinc-200 focus:outline-none"
                      />
                    </div>
                  );
                })()}
              </div>
            )}
          </>
        )}

        {tab === 'changes' && (
          <div className="flex-1 overflow-y-auto p-2.5">
            {checkpoints.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-4 text-center">
                <GitCompareArrows size={22} className="mb-2 text-zinc-600" />
                <p className="text-[12.5px] text-zinc-300">No file changes yet</p>
                <p className="mt-1 text-[11.5px] text-zinc-500">
                  Every edit, creation, or delete made in this thread appears here with 1-click Undo.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {activeCount > 1 && (
                  <button
                    onClick={onRevertAllCheckpoints}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.05] py-1.5 text-[11.5px] font-medium text-zinc-200 transition hover:bg-white/[0.12]"
                  >
                    <RotateCcw size={11.5} />
                    Undo All ({activeCount} changes)
                  </button>
                )}
                {[...checkpoints].reverse().map((cp) => {
                  const isOpen = expandedCp === cp.id;
                  return (
                    <div
                      key={cp.id}
                      className="overflow-hidden rounded-xl border border-white/[0.09] bg-black/25"
                    >
                      <div
                        onClick={() => setExpandedCp(isOpen ? null : cp.id)}
                        className="flex cursor-pointer items-center justify-between gap-2 px-2.5 py-2 hover:bg-white/[0.05]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-mono text-[11.5px] text-zinc-100">
                            {cp.relativePath}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-[10.5px]">
                            <span className="capitalize text-zinc-500">{cp.action}</span>
                            <span className="font-mono text-emerald-400">+{cp.additions}</span>
                            <span className="font-mono text-rose-400">-{cp.deletions}</span>
                            {cp.reverted && <span className="text-zinc-500">· Reverted</span>}
                          </div>
                        </div>
                        {!cp.reverted && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onRevertCheckpoint(cp.id);
                            }}
                            className="flex shrink-0 items-center gap-1 rounded-md border border-white/[0.12] bg-white/[0.06] px-2 py-1 text-[10.5px] text-zinc-200 hover:bg-white/[0.12]"
                          >
                            <RotateCcw size={10} />
                            Undo
                          </button>
                        )}
                      </div>
                      {isOpen && (
                        <div className="border-t border-white/[0.07] p-1.5">
                          <DiffViewer diffText={cp.diffText} maxHeight={240} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'terminal' && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-1.5 text-[11px] text-zinc-400">
              <span className="truncate font-mono">
                {projectPath ? projectPath.split(/[/\\]/).filter(Boolean).pop() : 'PowerShell'}
              </span>
              {terminalEntries.length > 0 && (
                <button
                  onClick={onClearTerminal}
                  title="Clear output"
                  className="rounded p-1 text-zinc-500 hover:bg-white/[0.08] hover:text-zinc-200"
                >
                  <Trash2 size={11.5} />
                </button>
              )}
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto bg-black/30 p-2.5 font-mono text-[11px]">
              {terminalEntries.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center p-4 text-center font-sans">
                  <TerminalSquare size={22} className="mb-2 text-zinc-600" />
                  <p className="text-[12.5px] text-zinc-300">PowerShell &amp; SSH log</p>
                  <p className="mt-1 text-[11.5px] text-zinc-500">
                    Run commands below or let Aetherity execute local/SSH commands with your approval.
                  </p>
                </div>
              ) : (
                terminalEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="overflow-hidden rounded-lg border border-white/[0.08] bg-black/40 p-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10.5px]">
                      <span className="truncate text-zinc-200">
                        <span className="mr-1.5 rounded bg-white/[0.09] px-1.5 py-[1px] text-[9.5px] uppercase text-zinc-300">
                          {entry.source}
                        </span>
                        $ {entry.command}
                      </span>
                      <span
                        className={`shrink-0 ${
                          entry.exitCode === 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        exit {entry.exitCode ?? '?'}
                      </span>
                    </div>
                    {entry.stdout && (
                      <pre className="mt-1.5 whitespace-pre-wrap break-all text-zinc-300">
                        {entry.stdout}
                      </pre>
                    )}
                    {entry.stderr && (
                      <pre className="mt-1.5 whitespace-pre-wrap break-all text-rose-300">
                        {entry.stderr}
                      </pre>
                    )}
                  </div>
                ))
              )}
              <div ref={termEndRef} />
            </div>

            <form
              onSubmit={submitCommand}
              className="flex items-center gap-1.5 border-t border-white/[0.08] bg-black/40 p-2"
            >
              <span className="font-mono text-[11px] text-zinc-500">PS&gt;</span>
              <input
                value={cmdInput}
                onChange={(e) => setCmdInput(e.target.value)}
                disabled={runningCmd}
                placeholder="Run PowerShell command..."
                className="min-w-0 flex-1 bg-transparent font-mono text-[11.5px] text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
              />
              {runningCmd && <Loader2 size={12} className="animate-spin text-zinc-300" />}
            </form>
          </div>
        )}

        {tab === 'engine' && (
          <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
            <div className="rounded-xl border border-white/[0.09] bg-black/25 p-3">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-zinc-100">llama.cpp (Vulkan)</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    engineStatus?.running
                      ? 'bg-white/15 text-white'
                      : engineStatus?.loading
                      ? 'bg-amber-500/15 text-amber-300'
                      : engineStatus?.installed
                      ? 'bg-white/[0.06] text-zinc-300'
                      : 'bg-white/[0.1] text-zinc-200'
                  }`}
                >
                  {engineStatus?.running
                    ? 'Running'
                    : engineStatus?.loading
                    ? 'Loading'
                    : engineStatus?.installed
                    ? 'Idle'
                    : 'Not Installed'}
                </span>
              </div>

              {engineStatus?.activeModelName && (
                <p className="mt-1.5 truncate text-[11.5px] text-zinc-400">
                  Active: <span className="text-white">{engineStatus.activeModelName}</span>
                </p>
              )}

              {engineStatus?.hardware && (
                <div className="mt-2.5 space-y-1 border-t border-white/[0.07] pt-2 text-[11px] text-zinc-500">
                  <div className="truncate">{engineStatus.hardware.cpuName}</div>
                  <div>
                    OS RAM: {engineStatus.hardware.freeRamGB} / {engineStatus.hardware.totalRamGB} GB free
                  </div>
                </div>
              )}

              <div className="mt-3 flex items-center gap-1.5">
                {engineStatus?.running || engineStatus?.loading ? (
                  <button
                    onClick={onStopEngine}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 py-1.5 text-[11.5px] font-medium text-rose-200 hover:bg-rose-500/20"
                  >
                    <Square size={11} fill="currentColor" />
                    Stop Server
                  </button>
                ) : engineStatus?.installed && installedModels.length > 0 ? (
                  <button
                    onClick={() => onStartEngine(fastModelId || installedModels[0].id)}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white py-1.5 text-[11.5px] font-medium text-zinc-950 hover:bg-zinc-200"
                  >
                    <Play size={11} fill="currentColor" />
                    Start Model
                  </button>
                ) : (
                  <button
                    onClick={onOpenModels}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-white py-1.5 text-[11.5px] font-medium text-zinc-950 hover:bg-zinc-200"
                  >
                    Open Model Manager
                  </button>
                )}
              </div>
            </div>

            {engineStatus?.lastError && (
              <div className="rounded-lg border border-rose-500/25 bg-rose-500/[0.08] p-2.5 text-[11px] text-rose-200">
                {engineStatus.lastError}
              </div>
            )}

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-black/35">
              <div className="border-b border-white/[0.07] px-2.5 py-1.5 text-[10.5px] font-medium text-zinc-500">
                Engine Logs
              </div>
              <div className="flex-1 overflow-y-auto p-2 font-mono text-[10.5px] leading-relaxed text-zinc-400">
                {engineStatus?.logs?.length ? (
                  engineStatus.logs.map((line, i) => (
                    <div key={i} className="whitespace-pre-wrap break-all">
                      {line}
                    </div>
                  ))
                ) : (
                  <span className="text-zinc-600">No server output yet.</span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
