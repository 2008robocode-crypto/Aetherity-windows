import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Cpu,
  ExternalLink,
  FileCode2,
  Folder,
  FolderOpen,
  GitCompareArrows,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  X,
} from 'lucide-react';
import {
  EngineStatus,
  FileDiffCheckpoint,
  FileEntry,
  InstalledModel,
  RightPaneTab,
} from '../types';
import { DiffViewer } from './DiffViewer';

interface RightPaneProps {
  tab: RightPaneTab;
  onTabChange: (tab: RightPaneTab) => void;
  projectPath: string | null;
  tree: FileEntry[];
  onRefreshTree: () => void;
  onPickProject: () => void;
  checkpoints: FileDiffCheckpoint[];
  onRevertCheckpoint: (checkpointId: string) => void;
  engineStatus: EngineStatus | null;
  installedModels: InstalledModel[];
  fastModelId: string | null;
  onStartEngine: (modelId: string) => void;
  onStopEngine: () => void;
  onOpenModels: () => void;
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
          <Folder size={12.5} className="shrink-0 text-amber-400/75" />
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
          ? 'bg-blue-500/15 text-blue-200'
          : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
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
  engineStatus,
  installedModels,
  fastModelId,
  onStartEngine,
  onStopEngine,
  onOpenModels,
}) => {
  const [previewFile, setPreviewFile] = useState<{ relPath: string; absPath: string; content: string } | null>(null);
  const [expandedCp, setExpandedCp] = useState<string | null>(null);

  const openFile = async (entry: FileEntry) => {
    if (!projectPath || entry.isDirectory) return;
    try {
      const content = await window.aetherity.workspace.readFile(projectPath, entry.relativePath);
      setPreviewFile({ relPath: entry.relativePath, absPath: entry.path, content });
    } catch {
      setPreviewFile({ relPath: entry.relativePath, absPath: entry.path, content: '(Unable to preview file)' });
    }
  };

  const activeCount = checkpoints.filter((c) => !c.reverted).length;

  return (
    <aside className="glass-panel flex w-[320px] shrink-0 flex-col rounded-2xl">
      {/* Tabs header */}
      <div className="flex h-10 items-center gap-1 border-b border-white/[0.06] px-2">
        {(
          [
            { id: 'files', label: 'Files', icon: FolderOpen },
            { id: 'changes', label: activeCount ? `Changes (${activeCount})` : 'Changes', icon: GitCompareArrows },
            { id: 'engine', label: 'Engine', icon: Cpu },
          ] as Array<{ id: RightPaneTab; label: string; icon: React.FC<{ size?: number }> }>
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => onTabChange(id)}
            className={`flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-medium transition ${
              tab === id
                ? 'bg-white/[0.09] text-zinc-100'
                : 'text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-300'
            }`}
          >
            <Icon size={12.5} />
            {label}
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="flex min-h-0 flex-1 flex-col">
        {tab === 'files' && (
          <>
            {!projectPath ? (
              <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
                <FolderOpen size={24} className="mb-2 text-zinc-600" />
                <p className="text-[12.5px] text-zinc-400">No project open</p>
                <p className="mt-1 text-[11.5px] text-zinc-600">
                  Open a folder so Aetherity can read, edit, and diff files directly.
                </p>
                <button
                  onClick={onPickProject}
                  className="mt-3 rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 py-1.5 text-[12px] text-zinc-200 transition hover:bg-white/[0.1]"
                >
                  Open Folder
                </button>
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex items-center justify-between border-b border-white/[0.05] px-3 py-1.5 text-[11px]">
                  <span className="truncate font-medium text-zinc-400" title={projectPath}>
                    {projectPath.split(/[/\\]/).filter(Boolean).pop()}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={onRefreshTree}
                      title="Refresh files"
                      className="rounded p-1 text-zinc-500 hover:bg-white/[0.07] hover:text-zinc-200"
                    >
                      <RefreshCw size={11.5} />
                    </button>
                    <button
                      onClick={() => window.aetherity.workspace.reveal(projectPath)}
                      title="Reveal in Explorer"
                      className="rounded p-1 text-zinc-500 hover:bg-white/[0.07] hover:text-zinc-200"
                    >
                      <ExternalLink size={11.5} />
                    </button>
                  </div>
                </div>

                <div className={`overflow-y-auto p-1.5 ${previewFile ? 'h-[45%] border-b border-white/[0.06]' : 'flex-1'}`}>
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

                {previewFile && (
                  <div className="flex min-h-0 flex-1 flex-col bg-[#0a0a0d]">
                    <div className="flex items-center justify-between border-b border-white/[0.06] px-2.5 py-1.5 text-[11px]">
                      <span className="truncate font-mono text-zinc-300">{previewFile.relPath}</span>
                      <button
                        onClick={() => setPreviewFile(null)}
                        className="rounded p-0.5 text-zinc-500 hover:bg-white/[0.08] hover:text-zinc-200"
                      >
                        <X size={12} />
                      </button>
                    </div>
                    <pre className="flex-1 overflow-auto p-2.5 font-mono text-[11px] leading-relaxed text-zinc-300">
                      {previewFile.content}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {tab === 'changes' && (
          <div className="flex-1 overflow-y-auto p-2.5">
            {checkpoints.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-4 text-center">
                <GitCompareArrows size={22} className="mb-2 text-zinc-600" />
                <p className="text-[12.5px] text-zinc-400">No file changes yet</p>
                <p className="mt-1 text-[11.5px] text-zinc-600">
                  Every edit, creation, or delete made in this conversation appears here with 1-click Undo.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {[...checkpoints].reverse().map((cp) => {
                  const isOpen = expandedCp === cp.id;
                  return (
                    <div
                      key={cp.id}
                      className="overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.02]"
                    >
                      <div
                        onClick={() => setExpandedCp(isOpen ? null : cp.id)}
                        className="flex cursor-pointer items-center justify-between gap-2 px-2.5 py-2 hover:bg-white/[0.04]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-mono text-[11.5px] text-zinc-200">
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
                            className="flex shrink-0 items-center gap-1 rounded-md border border-white/[0.1] bg-white/[0.05] px-2 py-1 text-[10.5px] text-zinc-200 hover:bg-white/[0.1]"
                          >
                            <RotateCcw size={10} />
                            Undo
                          </button>
                        )}
                      </div>
                      {isOpen && (
                        <div className="border-t border-white/[0.06] p-1.5">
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

        {tab === 'engine' && (
          <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-zinc-200">llama.cpp (Vulkan)</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    engineStatus?.running
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : engineStatus?.loading
                      ? 'bg-amber-500/15 text-amber-300'
                      : engineStatus?.installed
                      ? 'bg-zinc-700/50 text-zinc-300'
                      : 'bg-blue-500/15 text-blue-300'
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
                  Active: <span className="text-zinc-200">{engineStatus.activeModelName}</span>
                </p>
              )}

              {engineStatus?.hardware && (
                <div className="mt-2.5 space-y-1 border-t border-white/[0.06] pt-2 text-[11px] text-zinc-500">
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
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-100 py-1.5 text-[11.5px] font-medium text-zinc-950 hover:bg-white"
                  >
                    <Play size={11} fill="currentColor" />
                    Start Model
                  </button>
                ) : (
                  <button
                    onClick={onOpenModels}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-500 py-1.5 text-[11.5px] font-medium text-white hover:bg-blue-400"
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

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#09090c]">
              <div className="border-b border-white/[0.06] px-2.5 py-1.5 text-[10.5px] font-medium text-zinc-500">
                Engine Logs
              </div>
              <div className="flex-1 overflow-y-auto p-2 font-mono text-[10.5px] leading-relaxed text-zinc-500">
                {engineStatus?.logs?.length ? (
                  engineStatus.logs.map((line, i) => (
                    <div key={i} className="whitespace-pre-wrap break-all">
                      {line}
                    </div>
                  ))
                ) : (
                  <span className="text-zinc-700">No server output yet.</span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
