import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  AtSign,
  Brain,
  ChevronDown,
  FileText,
  Folder,
  FolderOpen,
  Globe,
  Laptop,
  Plus,
  Shield,
  ShieldCheck,
  Sparkles,
  Square,
  X,
  Zap,
  TerminalSquare,
} from 'lucide-react';
import {
  AppSettings,
  InstalledModel,
  PermissionMode,
  ProjectRef,
  ThinkingMode,
} from '../types';

interface ComposerProps {
  projectPath: string | null;
  projects: ProjectRef[];
  workspaceFiles: string[];
  settings: AppSettings;
  installedModels: InstalledModel[];
  isGenerating: boolean;
  onSend: (text: string, mentions: string[], mode: ThinkingMode) => void;
  onStop: () => void;
  onPickProject: () => void;
  onSelectProject: (path: string | null) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenModels: () => void;
  onOpenPaneTab: (tab: 'terminal' | 'browser') => void;
  onNewThread: () => void;
  onNotify: (msg: string) => void;
}

interface SlashAction {
  cmd: string;
  label: string;
  desc: string;
  prompt?: string;
}

const SLASH_ACTIONS: SlashAction[] = [
  { cmd: '/fix', label: '/fix', desc: 'Find and fix bugs or errors in the workspace', prompt: 'Inspect this workspace, locate any errors or bugs, and fix them cleanly.' },
  { cmd: '/review', label: '/review', desc: 'Review current git changes and flag issues', prompt: 'Run git diff via run_command and review the changes concisely for bugs or risks.' },
  { cmd: '/explain', label: '/explain', desc: 'Explain workspace structure and key modules', prompt: 'Explain the architecture and key files of this workspace concisely.' },
  { cmd: '/test', label: '/test', desc: 'Run tests/build and summarize any failures', prompt: 'Detect the test or build command for this project, run it, and summarize the result.' },
  { cmd: '/browse', label: '/browse', desc: 'Open a URL in the built-in Agentic Browser' },
  { cmd: '/ssh', label: '/ssh', desc: 'Run a remote command on a saved SSH host' },
  { cmd: '/fast', label: '/fast', desc: 'Switch composer to Fast mode' },
  { cmd: '/think', label: '/think', desc: 'Switch composer to Thinking mode' },
  { cmd: '/turbo', label: '/turbo', desc: 'Enable Turbo (auto-apply local edits & commands)' },
  { cmd: '/ask', label: '/ask', desc: 'Enable Ask (approval cards before edits & commands)' },
  { cmd: '/new', label: '/new', desc: 'Start a fresh thread' },
  { cmd: '/clear', label: '/clear', desc: 'Clear current draft and mentions' },
];

export const Composer: React.FC<ComposerProps> = ({
  projectPath,
  projects,
  workspaceFiles,
  settings,
  installedModels,
  isGenerating,
  onSend,
  onStop,
  onPickProject,
  onSelectProject,
  onUpdateSettings,
  onOpenModels,
  onOpenPaneTab,
  onNewThread,
  onNotify,
}) => {
  const [text, setText] = useState('');
  const [mentions, setMentions] = useState<string[]>([]);
  const [plusOpen, setPlusOpen] = useState(false);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [permMenuOpen, setPermMenuOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [slashQuery, setSlashQuery] = useState<string | null>(null);
  const [slashIdx, setSlashIdx] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const mode = settings.thinkingMode;
  const permissionMode = settings.permissionMode;

  const activeModelName = settings.externalEnabled
    ? settings.externalMode === 'bearer'
      ? settings.externalBearerModel || 'Bearer Model'
      : (mode === 'thinking' ? settings.externalThinkingModel : settings.externalFastModel) || 'External Model'
    : (() => {
        const desiredId = mode === 'thinking' ? settings.thinkingModelId || settings.fastModelId : settings.fastModelId || settings.thinkingModelId;
        const found = installedModels.find((m) => m.id === desiredId) || installedModels[0];
        return found ? found.name.replace(/\s*\([^)]*\)/, '') : 'Select Model';
      })();

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setPlusOpen(false);
        setProjectMenuOpen(false);
        setModelMenuOpen(false);
        setPermMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [text]);

  const handleChange = (val: string) => {
    setText(val);
    if (val.startsWith('/') && !val.includes(' ')) {
      setSlashQuery(val.slice(1));
      setSlashIdx(0);
      setMentionQuery(null);
      return;
    }
    setSlashQuery(null);
    const match = val.match(/(?:^|\s)@([^\s]*)$/);
    if (match) {
      setMentionQuery(match[1]);
    } else {
      setMentionQuery(null);
    }
  };

  const filteredSlash =
    slashQuery !== null
      ? SLASH_ACTIONS.filter((a) => a.cmd.slice(1).includes(slashQuery.toLowerCase()))
      : [];

  const runSlashAction = (action: SlashAction) => {
    setSlashQuery(null);
    if (action.prompt) {
      setText('');
      onSend(action.prompt, mentions, mode);
      setMentions([]);
      return;
    }
    if (action.cmd === '/fast') {
      setText('');
      onUpdateSettings({ thinkingMode: 'fast' });
      onNotify('Switched to Fast mode.');
    } else if (action.cmd === '/think') {
      setText('');
      onUpdateSettings({ thinkingMode: 'thinking' });
      onNotify('Switched to Thinking mode.');
    } else if (action.cmd === '/turbo') {
      setText('');
      onUpdateSettings({ permissionMode: 'turbo' });
      onNotify('Permission mode: Turbo (auto-apply).');
    } else if (action.cmd === '/ask') {
      setText('');
      onUpdateSettings({ permissionMode: 'ask' });
      onNotify('Permission mode: Ask (approval required).');
    } else if (action.cmd === '/new') {
      setText('');
      onNewThread();
    } else if (action.cmd === '/clear') {
      setText('');
      setMentions([]);
    } else if (action.cmd === '/browse') {
      setText('Open in the built-in browser and summarize: https://');
      onOpenPaneTab('browser');
      textareaRef.current?.focus();
    } else if (action.cmd === '/ssh') {
      setText('Using ssh_exec on my saved host, run: ');
      textareaRef.current?.focus();
    }
  };

  const insertMention = (fileRel: string) => {
    setText((prev) => prev.replace(/(?:^|\s)@([^\s]*)$/, (m) => (m.startsWith(' ') ? ' ' : '')));
    setMentions((prev) => (prev.includes(fileRel) ? prev : [...prev, fileRel]));
    setMentionQuery(null);
    textareaRef.current?.focus();
  };

  const filteredMentions =
    mentionQuery !== null
      ? workspaceFiles
          .filter((f) => f.toLowerCase().includes(mentionQuery.toLowerCase()))
          .slice(0, 8)
      : [];

  const submit = () => {
    if (isGenerating) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    onSend(trimmed, mentions, mode);
    setText('');
    setMentions([]);
    setMentionQuery(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashQuery !== null && filteredSlash.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIdx((i) => (i + 1) % filteredSlash.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIdx((i) => (i - 1 + filteredSlash.length) % filteredSlash.length);
        return;
      }
      if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
        e.preventDefault();
        runSlashAction(filteredSlash[slashIdx] ?? filteredSlash[0]);
        return;
      }
    }
    if (e.key === 'Escape') {
      setMentionQuery(null);
      setSlashQuery(null);
      setPlusOpen(false);
      setProjectMenuOpen(false);
      setModelMenuOpen(false);
      setPermMenuOpen(false);
      return;
    }
    if (e.key === 'Enter') {
      const shouldSend =
        settings.sendKey === 'enter' ? !e.shiftKey : e.ctrlKey || e.metaKey;
      if (shouldSend) {
        e.preventDefault();
        submit();
      }
    }
  };

  const projectName = projectPath
    ? projectPath.split(/[/\\]/).filter(Boolean).pop() || projectPath
    : 'No Project';

  return (
    <div ref={containerRef} className="relative mx-auto w-full max-w-[740px] px-4 pb-5 pt-2">
      {/* / Slash Actions palette */}
      {slashQuery !== null && filteredSlash.length > 0 && (
        <div className="glass-panel absolute bottom-[calc(100%-4px)] left-4 z-40 w-[340px] overflow-hidden rounded-2xl p-1.5">
          <div className="px-2.5 py-1 text-[10.5px] font-medium text-zinc-400">
            Actions (↑↓ navigate · Enter run)
          </div>
          {filteredSlash.map((action, idx) => (
            <button
              key={action.cmd}
              onClick={() => runSlashAction(action)}
              className={`flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-1.5 text-left transition ${
                idx === slashIdx ? 'bg-white/[0.14] text-white' : 'text-zinc-300 hover:bg-white/[0.08]'
              }`}
            >
              <span className="font-mono text-[12px] font-medium text-white">{action.label}</span>
              <span className="truncate text-[11px] text-zinc-400">{action.desc}</span>
            </button>
          ))}
        </div>
      )}

      {/* Mention autocomplete popup */}
      {mentionQuery !== null && (
        <div className="absolute bottom-[calc(100%-4px)] left-4 z-40 w-[340px] overflow-hidden rounded-xl border border-white/[0.12] bg-panel p-1.5 shadow-2xl">
          <div className="px-2 py-1 text-[10.5px] font-medium text-zinc-500">
            {projectPath ? 'Mention file or folder' : 'Open a project folder first to use @mentions'}
          </div>
          {filteredMentions.length > 0 ? (
            filteredMentions.map((file) => (
              <button
                key={file}
                onClick={() => insertMention(file)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] text-zinc-200 transition hover:bg-white/[0.08]"
              >
                {file.endsWith('/') ? (
                  <Folder size={13} className="shrink-0 text-amber-400/80" />
                ) : (
                  <FileText size={13} className="shrink-0 text-zinc-400" />
                )}
                <span className="truncate font-mono text-[11.5px]">{file}</span>
              </button>
            ))
          ) : (
            <div className="px-2 py-2 text-[11.5px] text-zinc-600">
              {projectPath ? 'No matching files.' : 'Click "No Project" below to choose a workspace.'}
            </div>
          )}
        </div>
      )}

      {/* + Add Context Popover matching screenshot */}
      {plusOpen && (
        <div className="absolute bottom-[68px] left-5 z-40 w-[210px] overflow-hidden rounded-xl border border-white/[0.12] bg-[#141418] p-1.5 shadow-2xl">
          <div className="px-2.5 py-1 text-[10.5px] font-medium text-zinc-500">Add Context</div>
          <button
            onClick={() => {
              setPlusOpen(false);
              if (!projectPath) {
                onPickProject();
              } else {
                setText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@`);
                setMentionQuery('');
                textareaRef.current?.focus();
              }
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[12.5px] text-zinc-200 hover:bg-white/[0.08]"
          >
            <FileText size={14} className="text-zinc-400" />
            Files
          </button>
          <button
            onClick={() => {
              setPlusOpen(false);
              onPickProject();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[12.5px] text-zinc-200 hover:bg-white/[0.08]"
          >
            <Folder size={14} className="text-zinc-400" />
            Folder
          </button>
          <button
            onClick={() => {
              setPlusOpen(false);
              setText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@`);
              setMentionQuery('');
              textareaRef.current?.focus();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[12.5px] text-zinc-200 hover:bg-white/[0.08]"
          >
            <AtSign size={14} className="text-zinc-400" />
            Mentions
          </button>
          <button
            onClick={() => {
              setPlusOpen(false);
              onOpenPaneTab('terminal');
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[12.5px] text-zinc-200 hover:bg-white/[0.08]"
          >
            <TerminalSquare size={14} className="text-zinc-300" />
            Terminal / SSH
          </button>
          <button
            onClick={() => {
              setPlusOpen(false);
              onOpenPaneTab('browser');
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[12.5px] text-zinc-200 hover:bg-white/[0.08]"
          >
            <Globe size={14} className="text-zinc-300" />
            Built-in Browser
          </button>
        </div>
      )}

      {/* Floating Composer Shell */}
      <div className="composer-shell rounded-3xl">
        {/* Top bar inside composer: This Computer / Project */}
        <div className="flex items-center gap-2 border-b border-white/[0.06] px-3.5 py-2 text-[12px]">
          <span className="flex items-center gap-1.5 text-zinc-400">
            <Laptop size={12.5} />
            This Computer
          </span>

          <div className="relative">
            <button
              onClick={() => {
                setProjectMenuOpen((v) => !v);
                setPlusOpen(false);
                setModelMenuOpen(false);
                setPermMenuOpen(false);
              }}
              className="flex items-center gap-1.5 rounded-md px-2 py-0.5 text-zinc-300 transition hover:bg-white/[0.07] hover:text-zinc-100"
            >
              <FolderOpen size={12.5} className={projectPath ? 'text-blue-400' : 'text-zinc-500'} />
              <span className="max-w-[180px] truncate">{projectName}</span>
              <ChevronDown size={11} className="text-zinc-500" />
            </button>

            {projectMenuOpen && (
              <div className="absolute bottom-8 left-0 z-40 w-[260px] overflow-hidden rounded-xl border border-white/[0.12] bg-[#141418] p-1.5 shadow-2xl">
                <button
                  onClick={() => {
                    setProjectMenuOpen(false);
                    onPickProject();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] font-medium text-blue-300 hover:bg-white/[0.08]"
                >
                  <FolderOpen size={13} />
                  Open Folder...
                </button>
                {projectPath && (
                  <button
                    onClick={() => {
                      setProjectMenuOpen(false);
                      onSelectProject(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-zinc-400 hover:bg-white/[0.06]"
                  >
                    <X size={13} />
                    Clear Active Project
                  </button>
                )}
                {projects.length > 0 && (
                  <>
                    <div className="my-1 border-t border-white/[0.06]" />
                    <div className="px-2.5 py-1 text-[10px] font-medium text-zinc-500">Recent Projects</div>
                    {projects.slice(0, 6).map((p) => (
                      <button
                        key={p.path}
                        onClick={() => {
                          setProjectMenuOpen(false);
                          onSelectProject(p.path);
                        }}
                        className="flex w-full flex-col rounded-lg px-2.5 py-1.5 text-left transition hover:bg-white/[0.07]"
                      >
                        <span className="truncate text-[12px] text-zinc-200">{p.name}</span>
                        <span className="truncate text-[10px] text-zinc-500">{p.path}</span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Mention chips */}
        {mentions.length > 0 && (
          <div className="flex flex-wrap gap-1.5 px-3.5 pt-2">
            {mentions.map((m) => (
              <span
                key={m}
                className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 font-mono text-[11px] text-blue-200"
              >
                @{m}
                <button
                  onClick={() => setMentions((prev) => prev.filter((x) => x !== m))}
                  className="ml-0.5 text-blue-300/70 hover:text-white"
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          rows={1}
          value={text}
          onChange={(e) => handleChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask anything, @ to mention, / for actions"
          className="w-full resize-none bg-transparent px-4 pb-2 pt-3 text-[13.5px] leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
        />

        {/* Bottom controls matching screenshot */}
        <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5 pt-1">
          <div className="flex items-center gap-1">
            {/* + Context button */}
            <button
              onClick={() => {
                setPlusOpen((v) => !v);
                setModelMenuOpen(false);
                setPermMenuOpen(false);
                setProjectMenuOpen(false);
              }}
              title="Add context"
              className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/[0.08] hover:text-zinc-100"
            >
              <Plus size={16} />
            </button>

            {/* Model selector */}
            <div className="relative">
              <button
                onClick={() => {
                  setModelMenuOpen((v) => !v);
                  setPlusOpen(false);
                  setPermMenuOpen(false);
                  setProjectMenuOpen(false);
                }}
                className="flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12px] text-zinc-300 transition hover:bg-white/[0.07] hover:text-white"
              >
                <Sparkles size={12.5} className="text-blue-400" />
                <span className="max-w-[165px] truncate">{activeModelName}</span>
                <ChevronDown size={11} className="text-zinc-500" />
              </button>

              {modelMenuOpen && (
                <div className="absolute bottom-9 left-0 z-40 w-[275px] overflow-hidden rounded-xl border border-white/[0.12] bg-[#141418] p-1.5 shadow-2xl">
                  <div className="px-2.5 py-1 text-[10.5px] font-medium text-zinc-500">
                    Installed Local Models ({mode === 'thinking' ? 'Thinking slot' : 'Fast slot'})
                  </div>
                  {installedModels.length === 0 ? (
                    <div className="px-2.5 py-2 text-[11.5px] text-zinc-500">
                      No local models downloaded yet.
                    </div>
                  ) : (
                    installedModels.map((m) => {
                      const isActive =
                        mode === 'thinking'
                          ? settings.thinkingModelId === m.id
                          : settings.fastModelId === m.id;
                      return (
                        <button
                          key={m.id}
                          onClick={() => {
                            if (mode === 'thinking') {
                              onUpdateSettings({ thinkingModelId: m.id, externalEnabled: false });
                            } else {
                              onUpdateSettings({ fastModelId: m.id, externalEnabled: false });
                            }
                            setModelMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[12px] transition hover:bg-white/[0.08] ${
                            isActive ? 'bg-white/[0.07] text-white' : 'text-zinc-300'
                          }`}
                        >
                          <span className="truncate pr-2">{m.name}</span>
                          {m.supportsThinking && (
                            <span className="shrink-0 rounded bg-violet-500/15 px-1.5 py-[1px] text-[9.5px] text-violet-300">
                              Think
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                  <div className="my-1 border-t border-white/[0.06]" />
                  <button
                    onClick={() => {
                      setModelMenuOpen(false);
                      onOpenModels();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12px] text-blue-300 hover:bg-white/[0.07]"
                  >
                    Manage Models &amp; Vulkan Engine...
                  </button>
                </div>
              )}
            </div>

            {/* Fast / Thinking Dual Mode Switcher */}
            <div className="ml-0.5 flex h-7 items-center rounded-lg border border-white/[0.12] bg-white/[0.04] p-0.5 text-[11px]">
              <button
                onClick={() => onUpdateSettings({ thinkingMode: 'fast' })}
                title="Fast mode: crisp direct edits, minimal overhead"
                className={`flex h-6 items-center gap-1 rounded-md px-2 font-medium transition ${
                  mode === 'fast'
                    ? 'bg-white text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Zap size={11} />
                Fast
              </button>
              <button
                onClick={() => onUpdateSettings({ thinkingMode: 'thinking' })}
                title="Thinking mode: deep reasoning with collapsible Thought drawer"
                className={`flex h-6 items-center gap-1 rounded-md px-2 font-medium transition ${
                  mode === 'thinking'
                    ? 'bg-white text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Brain size={11} />
                Think
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Permission mode dropdown (Turbo / Ask) */}
            <div className="relative">
              <button
                onClick={() => {
                  setPermMenuOpen((v) => !v);
                  setPlusOpen(false);
                  setModelMenuOpen(false);
                  setProjectMenuOpen(false);
                }}
                className="flex h-7 items-center gap-1 rounded-full px-2 text-[11.5px] text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-200"
              >
                {permissionMode === 'turbo' ? (
                  <Shield size={12.5} className="text-amber-400/90" />
                ) : (
                  <ShieldCheck size={12.5} className="text-emerald-400/90" />
                )}
                <span className="capitalize">{permissionMode}</span>
                <ChevronDown size={10.5} />
              </button>

              {permMenuOpen && (
                <div className="absolute bottom-9 right-0 z-40 w-[230px] overflow-hidden rounded-xl border border-white/[0.12] bg-[#141418] p-1.5 shadow-2xl">
                  {(['ask', 'turbo'] as PermissionMode[]).map((pm) => (
                    <button
                      key={pm}
                      onClick={() => {
                        onUpdateSettings({ permissionMode: pm });
                        setPermMenuOpen(false);
                      }}
                      className={`flex w-full flex-col rounded-lg px-2.5 py-2 text-left transition hover:bg-white/[0.07] ${
                        permissionMode === pm ? 'bg-white/[0.06]' : ''
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-[12px] font-medium capitalize text-zinc-100">
                        {pm === 'turbo' ? (
                          <Shield size={12} className="text-amber-400" />
                        ) : (
                          <ShieldCheck size={12} className="text-emerald-400" />
                        )}
                        {pm}
                      </span>
                      <span className="mt-0.5 text-[10.5px] text-zinc-500">
                        {pm === 'turbo'
                          ? 'Auto-apply workspace file edits (reversible via Undo).'
                          : 'Show diff & ask approval before edits, creates, or deletes.'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Send / Stop button */}
            {isGenerating ? (
              <button
                onClick={onStop}
                title="Stop generation"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500/90 text-white transition hover:bg-rose-400"
              >
                <Square size={12} fill="currentColor" />
              </button>
            ) : (
              <button
                onClick={submit}
                disabled={!text.trim()}
                title="Send message"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-zinc-950 shadow-[0_0_20px_-6px_rgba(255,255,255,0.65)] transition hover:bg-zinc-200 disabled:bg-white/[0.1] disabled:text-zinc-500 disabled:shadow-none"
              >
                <ArrowUp size={15} strokeWidth={2.5} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
