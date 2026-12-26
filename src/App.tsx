import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AgentStreamEvent,
  AppSettings,
  AutomationTask,
  BrowserCommandRequest,
  Conversation,
  DownloadProgress,
  EngineStatus,
  FileEntry,
  InstalledModel,
  ModelCatalogEntry,
  ProjectRef,
  RightPaneTab,
  TerminalEntry,
  ThinkingMode,
} from './types';
import { TitleBar } from './components/TitleBar';
import { Sidebar } from './components/Sidebar';
import { HomeCanvas } from './components/HomeCanvas';
import { ChatView } from './components/ChatView';
import { Composer } from './components/Composer';
import { RightPane } from './components/RightPane';
import { BrowserPaneHandle } from './components/BrowserPane';
import { SettingsModal } from './components/SettingsModal';
import { AutomationsModal } from './components/AutomationsModal';
import { PluginsModal } from './components/PluginsModal';
import { CommandSearch } from './components/CommandSearch';

const DEFAULT_SETTINGS: AppSettings = {
  userName: 'Purav',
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
  downloadLocation: '',
  allowedUrls: ['localhost', '127.0.0.1'],
  deniedUrls: [],
  browserAllowAll: false,
};

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);

  const [projects, setProjects] = useState<ProjectRef[]>([]);
  const [draftProjectPath, setDraftProjectPath] = useState<string | null>(null);
  const [tree, setTree] = useState<FileEntry[]>([]);
  const [flatFiles, setFlatFiles] = useState<string[]>([]);

  const [engineStatus, setEngineStatus] = useState<EngineStatus | null>(null);
  const [catalog, setCatalog] = useState<ModelCatalogEntry[]>([]);
  const [installedModels, setInstalledModels] = useState<InstalledModel[]>([]);
  const [downloads, setDownloads] = useState<Record<string, DownloadProgress>>({});

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [rightPaneOpen, setRightPaneOpen] = useState(false);
  const [rightTab, setRightTab] = useState<RightPaneTab>('files');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('general');
  const [automationsOpen, setAutomationsOpen] = useState(false);
  const [pluginsOpen, setPluginsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [terminalEntries, setTerminalEntries] = useState<TerminalEntry[]>([]);
  const [requestedFile, setRequestedFile] = useState<string | null>(null);
  const browserRef = useRef<BrowserPaneHandle>(null);
  const toastTimer = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const activeConversation = conversations.find((c) => c.id === activeId) ?? null;
  const activeProjectPath = activeConversation ? activeConversation.projectPath : draftProjectPath;

  const refreshWorkspace = useCallback(async (projectPath: string | null) => {
    if (!projectPath) {
      setTree([]);
      setFlatFiles([]);
      return;
    }
    try {
      const [t, f] = await Promise.all([
        window.aetherity.workspace.tree(projectPath),
        window.aetherity.workspace.flatFiles(projectPath),
      ]);
      setTree(t);
      setFlatFiles(f);
    } catch {
      setTree([]);
      setFlatFiles([]);
    }
  }, []);

  // Initial load & IPC listeners
  useEffect(() => {
    (async () => {
      const [s, convs, projs, cat, inst, eng, max] = await Promise.all([
        window.aetherity.settings.get(),
        window.aetherity.conversations.list(),
        window.aetherity.projects.list(),
        window.aetherity.models.catalog(),
        window.aetherity.models.installed(),
        window.aetherity.engine.status(),
        window.aetherity.window.isMaximized(),
      ]);
      setSettings(s);
      setConversations(convs);
      setProjects(projs);
      setCatalog(cat);
      setInstalledModels(inst);
      setEngineStatus(eng);
      setIsMaximized(max);
      if (s.interfaceLayout === 'engineering' && projs.length > 0) {
        setDraftProjectPath(projs[0].path);
      }
    })();

    const offMax = window.aetherity.window.onMaximizedChange(setIsMaximized);
    const offEng = window.aetherity.engine.onStatus(setEngineStatus);
    const offTerm = window.aetherity.terminal.onEntry((entry) => {
      setTerminalEntries((prev) => [...prev.slice(-120), entry]);
      setRightPaneOpen(true);
    });
    const offDl = window.aetherity.downloads.onProgress((p) => {
      setDownloads((prev) => ({ ...prev, [p.id]: p }));
      if (p.status === 'done' && p.kind === 'model') {
        window.aetherity.models.installed().then(setInstalledModels);
        window.aetherity.settings.get().then(setSettings);
        notify(`Downloaded ${p.label}`);
      } else if (p.status === 'done' && p.kind === 'engine') {
        window.aetherity.engine.status().then(setEngineStatus);
        notify('llama.cpp Vulkan engine is ready!');
      }
    });

    const offAgent = window.aetherity.agent.onEvent((ev: AgentStreamEvent) => {
      if (ev.type === 'status') {
        setStatusText(ev.statusText ?? null);
        return;
      }
      if (ev.type === 'done' || ev.type === 'error') {
        setStatusText(null);
        setIsGenerating(false);
      }

      setConversations((prev) =>
        prev.map((conv) => {
          if (conv.id !== ev.conversationId) return conv;
          const msgs = [...conv.messages];
          let idx = msgs.findIndex((m) => m.id === ev.messageId);
          if (idx === -1) {
            msgs.push({
              id: ev.messageId,
              role: 'assistant',
              content: '',
              thinking: '',
              toolCalls: [],
              timestamp: Date.now(),
              isStreaming: true,
              modelLabel: ev.modelLabel,
            });
            idx = msgs.length - 1;
          }
          const msg = { ...msgs[idx] };
          let checkpoints = conv.checkpoints;

          if (ev.type === 'start') {
            msg.modelLabel = ev.modelLabel;
            msg.isStreaming = true;
          } else if (ev.type === 'content' && ev.text) {
            msg.content += ev.text;
          } else if (ev.type === 'thinking' && ev.text) {
            msg.thinking = (msg.thinking ?? '') + ev.text;
          } else if ((ev.type === 'tool_call' || ev.type === 'tool_update' || ev.type === 'tool_approval_needed') && ev.toolCall) {
            const existing = msg.toolCalls ? [...msg.toolCalls] : [];
            const ti = existing.findIndex((t) => t.id === ev.toolCall!.id);
            if (ti >= 0) existing[ti] = ev.toolCall;
            else existing.push(ev.toolCall);
            msg.toolCalls = existing;
          } else if (ev.type === 'checkpoint' && ev.checkpoint) {
            checkpoints = [...conv.checkpoints, ev.checkpoint];
          } else if (ev.type === 'done') {
            msg.isStreaming = false;
            msg.elapsedMs = ev.elapsedMs;
          } else if (ev.type === 'error') {
            msg.isStreaming = false;
            msg.error = ev.error;
          }

          msgs[idx] = msg;
          return { ...conv, messages: msgs, checkpoints, updatedAt: Date.now() };
        })
      );

      if (ev.type === 'checkpoint') {
        refreshWorkspace(activeProjectPath);
      }
    });

    return () => {
      offMax();
      offEng();
      offTerm();
      offDl();
      offAgent();
    };
  }, [notify, refreshWorkspace, activeProjectPath]);

  // Dedicated browser RPC listener so workspace switches never drop in-flight browser commands
  useEffect(() => {
    const offBrowser = window.aetherity.browser.onCommand(async (req: BrowserCommandRequest) => {
      setRightPaneOpen(true);
      setRightTab('browser');
      let tries = 0;
      while (!browserRef.current && tries < 40) {
        await new Promise((r) => setTimeout(r, 80));
        tries++;
      }
      if (!browserRef.current) {
        window.aetherity.browser.sendResult({
          requestId: req.requestId,
          ok: false,
          error: 'Built-in browser failed to mount.',
        });
        return;
      }
      const res = await browserRef.current.executeCommand(req);
      window.aetherity.browser.sendResult(res);
    });
    return () => {
      offBrowser();
    };
  }, []);

  useEffect(() => {
    refreshWorkspace(activeProjectPath);
  }, [activeProjectPath, refreshWorkspace]);

  // Global Ctrl+K search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Scheduled Automations runner (checks every 60s while idle)
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (isGenerating) return;
      const list = settings.automations ?? [];
      const now = Date.now();
      const due = list.find(
        (t) =>
          t.enabled &&
          t.lastRunAt !== null &&
          now - t.lastRunAt >= t.intervalMinutes * 60_000
      );
      if (!due) return;
      const updated = list.map((a) => (a.id === due.id ? { ...a, lastRunAt: now } : a));
      updateSettings({ automations: updated });
      notify(`Running automation: ${due.name}`);
      handleSend(due.prompt, [], settings.thinkingMode);
    }, 60_000);
    return () => window.clearInterval(timer);
  });

  const updateSettings = async (patch: Partial<AppSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    await window.aetherity.settings.save(next);
  };

  const selectConversation = (id: string) => {
    setActiveId(id);
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIdx + 1);
      if (sliced[sliced.length - 1] === id) return prev;
      const next = [...sliced, id];
      setHistoryIdx(next.length - 1);
      return next;
    });
  };

  const goBack = () => {
    if (historyIdx > 0) {
      const nextIdx = historyIdx - 1;
      setHistoryIdx(nextIdx);
      setActiveId(history[nextIdx]);
    }
  };

  const goForward = () => {
    if (historyIdx < history.length - 1) {
      const nextIdx = historyIdx + 1;
      setHistoryIdx(nextIdx);
      setActiveId(history[nextIdx]);
    }
  };

  const handleNewConversation = () => {
    setActiveId(null);
  };

  const handleDeleteConversation = async (id: string) => {
    const updated = await window.aetherity.conversations.delete(id);
    setConversations(updated);
    if (activeId === id) setActiveId(null);
  };

  const handlePickProject = async () => {
    const res = await window.aetherity.projects.pickFolder();
    if (!res) return;
    setProjects(res.projects);
    if (activeId) {
      const updated = await window.aetherity.conversations.updateProject(activeId, res.path);
      if (updated) {
        setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      }
    } else {
      setDraftProjectPath(res.path);
    }
    setRightPaneOpen(true);
    setRightTab('files');
    notify(`Workspace opened: ${res.path.split(/[/\\]/).pop()}`);
  };

  const handleSelectProject = async (path: string | null) => {
    if (activeId) {
      const updated = await window.aetherity.conversations.updateProject(activeId, path);
      if (updated) {
        setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      }
    } else {
      setDraftProjectPath(path);
    }
    if (path) {
      setRightPaneOpen(true);
      setRightTab('files');
    }
  };

  const handleSend = async (text: string, mentions: string[], mode: ThinkingMode) => {
    let targetConvId = activeId;
    if (!targetConvId) {
      const { conversation, conversations: all } = await window.aetherity.conversations.create(
        draftProjectPath
      );
      targetConvId = conversation.id;
      setConversations(all);
      selectConversation(conversation.id);
    }

    // Optimistic user message
    const tempUserId = `temp-${Date.now()}`;
    setConversations((prev) =>
      prev.map((c) =>
        c.id === targetConvId
          ? {
              ...c,
              title: c.messages.length === 0 ? text.slice(0, 48) : c.title,
              messages: [
                ...c.messages,
                { id: tempUserId, role: 'user', content: text, mentions, timestamp: Date.now() },
              ],
              updatedAt: Date.now(),
            }
          : c
      )
    );

    setIsGenerating(true);
    setStatusText('Preparing...');
    try {
      const finalConv = await window.aetherity.agent.send(targetConvId, text, mentions, mode);
      setConversations((prev) => prev.map((c) => (c.id === finalConv.id ? finalConv : c)));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      notify(msg);
    } finally {
      setIsGenerating(false);
      setStatusText(null);
      refreshWorkspace(activeProjectPath);
    }
  };

  const handleRevertCheckpoint = async (checkpointId: string) => {
    if (!activeId) return;
    try {
      const updated = await window.aetherity.checkpoint.revert(activeId, checkpointId);
      setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      refreshWorkspace(activeProjectPath);
      notify('Change reverted.');
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRevertAllCheckpoints = async () => {
    if (!activeId) return;
    try {
      const updated = await window.aetherity.checkpoint.revertAll(activeId);
      setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      refreshWorkspace(activeProjectPath);
      notify('Reverted all changes in this thread.');
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err));
    }
  };

  const openSettings = (tab = 'general') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  };

  const orbTint =
    settings.accentColor === 'blue'
      ? 'bg-blue-400/[0.11]'
      : settings.accentColor === 'violet'
      ? 'bg-violet-400/[0.11]'
      : settings.accentColor === 'emerald'
      ? 'bg-emerald-400/[0.1]'
      : 'bg-white/[0.085]';

  return (
    <div className="liquid-backdrop relative flex h-screen w-screen flex-col gap-2 overflow-hidden p-2 text-zinc-100">
      {/* Ambient refractive light orbs behind the glass layers */}
      <div className={`pointer-events-none absolute -left-24 top-10 h-80 w-80 rounded-full blur-[90px] liquid-orb ${orbTint}`} />
      <div className="pointer-events-none absolute right-[-60px] top-1/3 h-96 w-96 rounded-full bg-zinc-200/[0.07] blur-[110px]" />
      <div className={`pointer-events-none absolute bottom-[-80px] left-1/3 h-72 w-[34rem] rounded-full blur-[100px] liquid-orb ${orbTint}`} />

      <TitleBar
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        rightPaneOpen={rightPaneOpen}
        onToggleRightPane={() => setRightPaneOpen((v) => !v)}
        canGoBack={historyIdx > 0}
        canGoForward={historyIdx < history.length - 1}
        onBack={goBack}
        onForward={goForward}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenModels={() => openSettings('models')}
        engineStatus={engineStatus}
        externalEnabled={settings.externalEnabled}
        isMaximized={isMaximized}
      />

      <div className="relative z-10 flex min-h-0 flex-1 gap-2 overflow-hidden">
        {sidebarOpen && (
          <Sidebar
            conversations={conversations}
            activeId={activeId}
            onNewConversation={handleNewConversation}
            onSelectConversation={selectConversation}
            onDeleteConversation={handleDeleteConversation}
            onOpenSettings={openSettings}
            onOpenAutomations={() => setAutomationsOpen(true)}
            onOpenPlugins={() => setPluginsOpen(true)}
          />
        )}

        {/* Main Center Liquid Glass Canvas */}
        <main className="glass-panel relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl">
          {!activeConversation || activeConversation.messages.length === 0 ? (
            <HomeCanvas
              userName={settings.userName || 'Purav'}
              hasEngine={Boolean(engineStatus?.installed)}
              hasModel={installedModels.length > 0}
              hasProject={Boolean(activeProjectPath)}
              externalEnabled={settings.externalEnabled}
              onPickProject={handlePickProject}
              onOpenModels={() => openSettings('models')}
              onQuickPrompt={(prompt) => handleSend(prompt, [], settings.thinkingMode)}
            />
          ) : (
            <ChatView
              messages={activeConversation.messages}
              checkpoints={activeConversation.checkpoints}
              statusText={statusText}
              onApproveTool={(id, approved) => window.aetherity.agent.approve(id, approved)}
              onRevertCheckpoint={handleRevertCheckpoint}
              onRetryPrompt={(prompt, mentions) =>
                handleSend(prompt, mentions ?? [], settings.thinkingMode)
              }
            />
          )}

          <Composer
            projectPath={activeProjectPath}
            projects={projects}
            workspaceFiles={flatFiles}
            settings={settings}
            installedModels={installedModels}
            isGenerating={isGenerating}
            onSend={handleSend}
            onStop={() => window.aetherity.agent.stop()}
            onPickProject={handlePickProject}
            onSelectProject={handleSelectProject}
            onUpdateSettings={updateSettings}
            onOpenModels={() => openSettings('models')}
            onOpenPaneTab={(t) => {
              setRightPaneOpen(true);
              setRightTab(t);
            }}
            onNewThread={handleNewConversation}
            onNotify={notify}
          />
        </main>

        {/* Collapsible Right Workspace Pane (4A + Terminal + Agentic Browser) */}
        {rightPaneOpen && (
          <RightPane
            tab={rightTab}
            onTabChange={setRightTab}
            projectPath={activeProjectPath}
            tree={tree}
            onRefreshTree={() => refreshWorkspace(activeProjectPath)}
            onPickProject={handlePickProject}
            checkpoints={activeConversation?.checkpoints ?? []}
            onRevertCheckpoint={handleRevertCheckpoint}
            onRevertAllCheckpoints={handleRevertAllCheckpoints}
            terminalEntries={terminalEntries}
            onRunCommand={async (cmd) => {
              await window.aetherity.terminal.run(cmd, activeProjectPath);
            }}
            onClearTerminal={() => setTerminalEntries([])}
            browserRef={browserRef}
            engineStatus={engineStatus}
            installedModels={installedModels}
            fastModelId={settings.fastModelId}
            onStartEngine={async (modelId) => {
              try {
                await window.aetherity.engine.start(modelId);
                notify('Local engine started.');
              } catch (err) {
                notify(err instanceof Error ? err.message : String(err));
              }
            }}
            onStopEngine={async () => {
              await window.aetherity.engine.stop();
              notify('Engine stopped.');
            }}
            onOpenModels={() => openSettings('models')}
            requestedFile={requestedFile}
            onClearRequestedFile={() => setRequestedFile(null)}
          />
        )}
      </div>

      {/* Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          initialTab={settingsTab}
          settings={settings}
          engineStatus={engineStatus}
          catalog={catalog}
          installedModels={installedModels}
          downloads={downloads}
          conversationCount={conversations.length}
          onClose={() => setSettingsOpen(false)}
          onUpdateSettings={updateSettings}
          onInstallEngine={async () => {
            try {
              await window.aetherity.engine.install();
            } catch (err) {
              notify(err instanceof Error ? err.message : String(err));
            }
          }}
          onCancelEngineInstall={() => window.aetherity.engine.cancelInstall()}
          onDownloadModel={async (id) => {
            try {
              await window.aetherity.models.download(id);
            } catch (err) {
              notify(err instanceof Error ? err.message : String(err));
            }
          }}
          onDownloadCustomModel={async (repoOrUrl, filename) => {
            try {
              notify('Starting custom Hugging Face download...');
              await window.aetherity.models.downloadCustom(repoOrUrl, filename);
            } catch (err) {
              notify(err instanceof Error ? err.message : String(err));
            }
          }}
          onCancelDownload={(id) => window.aetherity.models.cancelDownload(id)}
          onImportLocalGguf={async () => {
            try {
              const model = await window.aetherity.models.importLocal();
              if (model) {
                setInstalledModels(await window.aetherity.models.installed());
                setSettings(await window.aetherity.settings.get());
                notify(`Imported ${model.name}`);
              }
            } catch (err) {
              notify(err instanceof Error ? err.message : String(err));
            }
          }}
          onRemoveModel={async (modelId, deleteFile) => {
            const next = await window.aetherity.models.remove(modelId, deleteFile);
            setInstalledModels(next);
            setSettings(await window.aetherity.settings.get());
            notify('Model removed.');
          }}
          onStartModel={async (modelId) => {
            try {
              notify('Loading model on Vulkan...');
              await window.aetherity.engine.start(modelId);
              notify('Model loaded and ready!');
            } catch (err) {
              notify(err instanceof Error ? err.message : String(err));
            }
          }}
          onStopEngine={async () => {
            await window.aetherity.engine.stop();
            notify('Engine stopped.');
          }}
          onBrowseEngineExe={async () => {
            const status = await window.aetherity.engine.browseExe();
            if (status) {
              setEngineStatus(status);
              setSettings(await window.aetherity.settings.get());
              notify('Linked custom llama-server.exe');
            }
          }}
        />
      )}

      {automationsOpen && (
        <AutomationsModal
          automations={settings.automations ?? []}
          activeProjectPath={activeProjectPath}
          onClose={() => setAutomationsOpen(false)}
          onSave={(next) => updateSettings({ automations: next })}
          onRunNow={async (task: AutomationTask) => {
            setAutomationsOpen(false);
            const updated = (settings.automations ?? []).map((a) =>
              a.id === task.id ? { ...a, lastRunAt: Date.now() } : a
            );
            await updateSettings({ automations: updated });
            if (task.projectPath) setDraftProjectPath(task.projectPath);
            handleNewConversation();
            setTimeout(() => handleSend(task.prompt, [], settings.thinkingMode), 120);
          }}
        />
      )}

      {pluginsOpen && (
        <PluginsModal
          settings={settings}
          onClose={() => setPluginsOpen(false)}
          onUpdateSettings={updateSettings}
        />
      )}

      {/* Ctrl+K Search */}
      {searchOpen && (
        <CommandSearch
          conversations={conversations}
          workspaceFiles={flatFiles}
          onClose={() => setSearchOpen(false)}
          onSelectConversation={selectConversation}
          onPickPromptFile={(file) => {
            setRightPaneOpen(true);
            setRightTab('files');
            setRequestedFile(file);
          }}
        />
      )}

      {/* Toast */}
      {toast && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 rounded-xl border border-white/[0.12] bg-[#16161b]/95 px-4 py-2 text-[12.5px] text-zinc-100 shadow-2xl backdrop-blur">
          {toast}
        </div>
      )}
    </div>
  );
}
