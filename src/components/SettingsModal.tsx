import React, { useState } from 'react';
import {
  Briefcase,
  Check,
  Cpu,
  Download,
  FolderPlus,
  Globe,
  HardDrive,
  KeyRound,
  Loader2,
  Palette,
  Plus,
  Search,
  Server,
  Settings,
  Terminal,
  Trash2,
  Wrench,
  X,
  MessageSquare,
} from 'lucide-react';
import {
  AppSettings,
  DownloadProgress,
  EngineStatus,
  InstalledModel,
  ModelCatalogEntry,
  SshHost,
  formatBytes,
} from '../types';

interface SettingsModalProps {
  initialTab?: string;
  settings: AppSettings;
  engineStatus: EngineStatus | null;
  catalog: ModelCatalogEntry[];
  installedModels: InstalledModel[];
  downloads: Record<string, DownloadProgress>;
  conversationCount: number;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onInstallEngine: () => void;
  onCancelEngineInstall: () => void;
  onDownloadModel: (catalogId: string) => void;
  onDownloadCustomModel: (repoOrUrl: string, filename: string) => void;
  onCancelDownload: (id: string) => void;
  onImportLocalGguf: () => void;
  onRemoveModel: (modelId: string, deleteFile: boolean) => void;
  onStartModel: (modelId: string) => void;
  onStopEngine: () => void;
  onBrowseEngineExe: () => void;
}

const TABS = [
  { id: 'general', label: 'General', icon: Settings },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'models', label: 'Models', icon: Cpu },
  { id: 'environment', label: 'Environment', icon: Terminal },
  { id: 'browser', label: 'Browser', icon: Globe },
  { id: 'conversations', label: 'Conversations', icon: MessageSquare },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  initialTab = 'general',
  settings,
  engineStatus,
  catalog,
  installedModels,
  downloads,
  conversationCount,
  onClose,
  onUpdateSettings,
  onInstallEngine,
  onCancelEngineInstall,
  onDownloadModel,
  onDownloadCustomModel,
  onCancelDownload,
  onImportLocalGguf,
  onRemoveModel,
  onStartModel,
  onStopEngine,
  onBrowseEngineExe,
}) => {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [search, setSearch] = useState('');
  const [newHost, setNewHost] = useState({ label: '', host: '', port: '22', username: 'ubuntu', keyPath: '' });
  const [sshTestResult, setSshTestResult] = useState<Record<string, string>>({});
  const [externalTestMsg, setExternalTestMsg] = useState<string | null>(null);
  const [newAllowRule, setNewAllowRule] = useState('');
  const [newDenyRule, setNewDenyRule] = useState('');
  const [customRepo, setCustomRepo] = useState('');
  const [customFile, setCustomFile] = useState('');

  const addSshHost = () => {
    if (!newHost.label.trim() || !newHost.host.trim()) return;
    const item: SshHost = {
      id: `ssh-${Date.now()}`,
      label: newHost.label.trim(),
      host: newHost.host.trim(),
      port: parseInt(newHost.port, 10) || 22,
      username: newHost.username.trim(),
      keyPath: newHost.keyPath.trim(),
    };
    onUpdateSettings({ sshHosts: [...settings.sshHosts, item] });
    setNewHost({ label: '', host: '', port: '22', username: 'ubuntu', keyPath: '' });
  };

  const importSshHosts = async () => {
    const found = await window.aetherity.ssh.importConfig();
    if (found.length === 0) {
      setSshTestResult((prev) => ({ ...prev, _import: 'No hosts found in ~/.ssh/config' }));
      return;
    }
    const existingLabels = new Set(settings.sshHosts.map((h) => h.label.toLowerCase()));
    const fresh = found.filter((h) => !existingLabels.has(h.label.toLowerCase()));
    onUpdateSettings({ sshHosts: [...settings.sshHosts, ...fresh] });
    setSshTestResult((prev) => ({
      ...prev,
      _import: `Imported ${fresh.length} host(s) from ~/.ssh/config`,
    }));
  };

  const testSshHost = async (host: SshHost) => {
    setSshTestResult((prev) => ({ ...prev, [host.id]: 'Testing...' }));
    const res = await window.aetherity.ssh.test(host);
    setSshTestResult((prev) => ({
      ...prev,
      [host.id]: res.exitCode === 0 ? `Connected: ${res.stdout.split('\n').pop() || 'OK'}` : `Failed: ${res.stderr || `exit ${res.exitCode}`}`,
    }));
  };

  const filteredTabs = TABS.filter(
    (t) => !search.trim() || t.label.toLowerCase().includes(search.toLowerCase())
  );

  const engineDownload = downloads['llama-cpp-vulkan'];
  const isEngineDownloading =
    engineDownload &&
    (engineDownload.status === 'downloading' || engineDownload.status === 'extracting');

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-6 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-panel flex h-[82vh] max-h-[680px] w-full max-w-[920px] overflow-hidden rounded-3xl"
      >
        {/* Left Navigation Column */}
        <div className="flex w-[225px] shrink-0 flex-col border-r border-white/[0.08] bg-black/25 p-3">
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5">
            <Search size={13} className="text-zinc-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search settings"
              className="w-full bg-transparent text-[12px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none"
            />
          </div>

          <div className="px-2 pb-1 text-[10.5px] font-medium text-zinc-500">Settings</div>
          <nav className="flex-1 space-y-0.5">
            {filteredTabs.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={`flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-[12.5px] transition ${
                    active
                      ? 'border border-blue-500/40 bg-white/[0.07] font-medium text-zinc-100'
                      : 'border border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
                  }`}
                >
                  <Icon size={14} className={active ? 'text-blue-400' : 'text-zinc-500'} />
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="mt-2 border-t border-white/[0.06] pt-2.5 px-2 text-[11px] text-zinc-500">
            <div className="font-medium text-zinc-300">Aetherity v1.1.0</div>
            <div className="truncate text-[10.5px] text-zinc-600">Standalone · llama.cpp Vulkan</div>
          </div>
        </div>

        {/* Right Settings Content */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-start justify-between border-b border-white/[0.06] px-7 py-5">
            <div>
              <h2 className="text-[18px] font-semibold capitalize text-zinc-100">{activeTab}</h2>
              <p className="mt-0.5 text-[12.5px] text-zinc-500">
                {activeTab === 'general' && 'Configure agent execution, permissions, and input behavior.'}
                {activeTab === 'appearance' && 'Customize your greeting name and accent theme.'}
                {activeTab === 'models' &&
                  'Install the standalone llama.cpp (Vulkan) engine, download GGUF models, and map Fast/Thinking slots.'}
                {activeTab === 'environment' && 'Manage local workspace defaults and upcoming SSH host profiles.'}
                {activeTab === 'browser' && 'Configure built-in browser preferences and Browser Subagent URL rules.'}
                {activeTab === 'conversations' && 'Manage local chat history stored on this computer.'}
              </p>
            </div>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/[0.07] hover:text-zinc-100"
            >
              <X size={16} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-7 py-5">
            {/* GENERAL */}
            {activeTab === 'general' && (
              <div className="space-y-6">
                <section>
                  <h3 className="mb-2.5 text-[12.5px] font-medium text-zinc-200">Interface Layout</h3>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      {
                        id: 'knowledge' as const,
                        title: 'Knowledge Work',
                        desc: 'Simplified interface for research, writing, and everyday tasks.',
                        icon: Briefcase,
                      },
                      {
                        id: 'engineering' as const,
                        title: 'Software Engineering',
                        desc: 'Full interface with workspace files, live diffs, and engine controls.',
                        icon: Wrench,
                      },
                    ].map(({ id, title, desc, icon: Icon }) => {
                      const selected = settings.interfaceLayout === id;
                      return (
                        <button
                          key={id}
                          onClick={() => onUpdateSettings({ interfaceLayout: id })}
                          className={`rounded-xl border p-4 text-left transition ${
                            selected
                              ? 'border-blue-500/70 bg-blue-500/[0.06]'
                              : 'border-white/[0.08] bg-white/[0.02] hover:border-white/[0.15]'
                          }`}
                        >
                          <Icon size={16} className={selected ? 'text-blue-400' : 'text-zinc-400'} />
                          <div className="mt-2.5 text-[13px] font-medium text-zinc-100">{title}</div>
                          <div className="mt-1 text-[11.5px] leading-relaxed text-zinc-500">{desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="space-y-3 border-t border-white/[0.06] pt-5">
                  <h3 className="text-[12.5px] font-medium text-zinc-200">Permissions</h3>
                  <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                    <div>
                      <div className="text-[13px] text-zinc-200">This computer</div>
                      <div className="text-[11.5px] text-zinc-500">
                        Controls approval for local file edits and PowerShell commands.
                      </div>
                    </div>
                    <select
                      value={settings.permissionMode}
                      onChange={(e) =>
                        onUpdateSettings({ permissionMode: e.target.value as 'ask' | 'turbo' })
                      }
                      className="rounded-lg border border-white/[0.1] bg-[#16161b] px-3 py-1.5 text-[12px] text-zinc-200 focus:outline-none"
                    >
                      <option value="ask">Ask</option>
                      <option value="turbo">Turbo</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                    <div>
                      <div className="text-[13px] text-zinc-200">Remote (SSH)</div>
                      <div className="text-[11.5px] text-zinc-500">
                        Controls approval before running commands on saved SSH hosts.
                      </div>
                    </div>
                    <select
                      value={settings.remotePermissionMode}
                      onChange={(e) =>
                        onUpdateSettings({ remotePermissionMode: e.target.value as 'ask' | 'turbo' })
                      }
                      className="rounded-lg border border-white/[0.1] bg-[#16161b] px-3 py-1.5 text-[12px] text-zinc-200 focus:outline-none"
                    >
                      <option value="ask">Ask</option>
                      <option value="turbo">Turbo</option>
                    </select>
                  </div>
                </section>

                <section className="space-y-3 border-t border-white/[0.06] pt-5">
                  <h3 className="text-[12.5px] font-medium text-zinc-200">Input Box</h3>
                  <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                    <div>
                      <div className="text-[13px] text-zinc-200">Send message</div>
                      <div className="text-[11.5px] text-zinc-500">
                        Choose which key sends a message in the chat composer.
                      </div>
                    </div>
                    <div className="flex rounded-lg border border-white/[0.1] bg-[#16161b] p-0.5 text-[11.5px]">
                      {(['enter', 'ctrl+enter'] as const).map((k) => (
                        <button
                          key={k}
                          onClick={() => onUpdateSettings({ sendKey: k })}
                          className={`rounded-md px-2.5 py-1 transition ${
                            settings.sendKey === k ? 'bg-white/[0.12] text-white' : 'text-zinc-500'
                          }`}
                        >
                          {k === 'enter' ? 'Enter' : 'Ctrl+Enter'}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* APPEARANCE */}
            {activeTab === 'appearance' && (
              <div className="space-y-5">
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
                  <label className="block text-[12.5px] font-medium text-zinc-200">Greeting Name</label>
                  <p className="mt-0.5 text-[11.5px] text-zinc-500">Shown on the home canvas.</p>
                  <input
                    value={settings.userName}
                    onChange={(e) => onUpdateSettings({ userName: e.target.value })}
                    className="mt-2.5 w-64 rounded-lg border border-white/[0.1] bg-[#16161b] px-3 py-1.5 text-[13px] text-zinc-100 focus:border-blue-500/60 focus:outline-none"
                  />
                </div>

                <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
                  <div className="text-[12.5px] font-medium text-zinc-200">Accent Theme</div>
                  <div className="mt-3 flex gap-2.5">
                    {(
                      [
                        { id: 'blue', label: 'Electric Blue', swatch: 'bg-blue-500' },
                        { id: 'silver', label: 'Obsidian Silver', swatch: 'bg-zinc-300' },
                        { id: 'violet', label: 'Nebula Violet', swatch: 'bg-violet-500' },
                        { id: 'emerald', label: 'Emerald', swatch: 'bg-emerald-500' },
                      ] as const
                    ).map((a) => (
                      <button
                        key={a.id}
                        onClick={() => onUpdateSettings({ accentColor: a.id })}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-[12px] transition ${
                          settings.accentColor === a.id
                            ? 'border-white/[0.28] bg-white/[0.08] text-white'
                            : 'border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:bg-white/[0.05]'
                        }`}
                      >
                        <span className={`h-2.5 w-2.5 rounded-full ${a.swatch}`} />
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* MODELS & STANDALONE ENGINE */}
            {activeTab === 'models' && (
              <div className="space-y-6">
                {/* 1. Standalone llama.cpp Vulkan Engine Card */}
                <section className="rounded-xl border border-white/[0.09] bg-white/[0.02] p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-[13.5px] font-medium text-zinc-100">
                          Standalone llama.cpp Engine (Vulkan)
                        </h3>
                        {engineStatus?.installed ? (
                          <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10.5px] font-medium text-emerald-300">
                            <Check size={10} /> Installed
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-medium text-amber-300">
                            Setup Required
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[11.5px] text-zinc-500">
                        Downloads official <span className="font-mono text-zinc-400">win-vulkan-x64</span> binaries
                        from <span className="text-zinc-400">ggml-org/llama.cpp</span>. Works directly on AMD Radeon
                        8060S, NVIDIA, and Intel GPUs with zero Ollama or LM Studio needed.
                      </p>
                      {engineStatus?.hardware && (
                        <p className="mt-1.5 text-[11px] text-zinc-500">
                          Detected: <span className="text-zinc-300">{engineStatus.hardware.cpuName}</span> ·{' '}
                          {engineStatus.hardware.totalRamGB} GB OS-visible RAM
                        </p>
                      )}
                    </div>

                    {isEngineDownloading ? (
                      <button
                        onClick={onCancelEngineInstall}
                        className="shrink-0 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-[12px] text-rose-200 hover:bg-rose-500/20"
                      >
                        Cancel
                      </button>
                    ) : (
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <button
                          onClick={onInstallEngine}
                          className="flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-[12px] font-medium text-zinc-950 transition hover:bg-white"
                        >
                          <Download size={13} />
                          {engineStatus?.installed ? 'Update Engine' : 'Install Vulkan Engine'}
                        </button>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={onBrowseEngineExe}
                            className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-1 text-[10.5px] text-zinc-300 hover:bg-white/[0.1]"
                          >
                            Browse .exe
                          </button>
                          <button
                            onClick={() => window.aetherity.engine.openFolder()}
                            className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-1 text-[10.5px] text-zinc-300 hover:bg-white/[0.1]"
                          >
                            Open Folder
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {engineStatus?.lastError && (
                    <div className="mt-2.5 rounded-lg border border-rose-500/25 bg-rose-500/[0.08] px-3 py-2 text-[11.5px] text-rose-200">
                      {engineStatus.lastError}
                    </div>
                  )}

                  {engineDownload && (
                    <div className="mt-3 space-y-1">
                      <div className="flex justify-between text-[11px] text-zinc-400">
                        <span>{engineDownload.label}</span>
                        <span>
                          {engineDownload.status === 'extracting'
                            ? 'Extracting...'
                            : engineDownload.status === 'done'
                            ? 'Ready!'
                            : engineDownload.status === 'error'
                            ? engineDownload.error || 'Error'
                            : engineDownload.totalBytes
                            ? `${Math.round((engineDownload.receivedBytes / engineDownload.totalBytes) * 100)}% (${formatBytes(engineDownload.speedBps)}/s)`
                            : formatBytes(engineDownload.receivedBytes)}
                        </span>
                      </div>
                      {engineDownload.totalBytes > 0 && engineDownload.status === 'downloading' && (
                        <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className="h-full rounded-full bg-blue-500 transition-all"
                            style={{
                              width: `${Math.min(100, Math.round((engineDownload.receivedBytes / engineDownload.totalBytes) * 100))}%`,
                            }}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tuning row */}
                  <div className="mt-4 grid grid-cols-3 gap-3 border-t border-white/[0.06] pt-3">
                    <label className="text-[11px] text-zinc-400">
                      Context Limit
                      <select
                        value={settings.contextSize}
                        onChange={(e) => onUpdateSettings({ contextSize: Number(e.target.value) })}
                        className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#16161b] px-2.5 py-1.5 text-[12px] text-zinc-200 focus:outline-none"
                      >
                        <option value={8192}>8k tokens</option>
                        <option value={16384}>16k tokens (Recommended)</option>
                        <option value={32768}>32k tokens</option>
                        <option value={65536}>64k tokens</option>
                      </select>
                    </label>

                    <label className="text-[11px] text-zinc-400">
                      KV Cache Quant
                      <select
                        value={settings.kvCacheQuant}
                        onChange={(e) =>
                          onUpdateSettings({ kvCacheQuant: e.target.value as 'f16' | 'q8_0' | 'q4_0' })
                        }
                        className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#16161b] px-2.5 py-1.5 text-[12px] text-zinc-200 focus:outline-none"
                      >
                        <option value="q8_0">Q8_0 (Best balance)</option>
                        <option value="q4_0">Q4_0 (Lowest memory)</option>
                        <option value="f16">F16 (Full precision)</option>
                      </select>
                    </label>

                    <label className="flex flex-col justify-end text-[11px] text-zinc-400">
                      <span className="mb-1 flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#16161b] px-2.5 py-1.5 text-[12px] text-zinc-200">
                        <input
                          type="checkbox"
                          checked={settings.flashAttn}
                          onChange={(e) => onUpdateSettings({ flashAttn: e.target.checked })}
                          className="accent-blue-500"
                        />
                        Flash Attention
                      </span>
                    </label>
                  </div>
                </section>

                {/* 2. Fast & Thinking Slot Mapping */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[13px] font-medium text-zinc-200">Model Slots (Fast &amp; Thinking)</h3>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => window.aetherity.models.openFolder()}
                        className="rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 py-1 text-[11.5px] text-zinc-300 hover:bg-white/[0.08]"
                      >
                        Open Models Folder
                      </button>
                      <button
                        onClick={onImportLocalGguf}
                        className="flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 py-1 text-[11.5px] text-zinc-200 hover:bg-white/[0.08]"
                      >
                        <FolderPlus size={12.5} />
                        Import Local .gguf
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-[11.5px] text-zinc-400">
                      Fast Mode Model (direct edits)
                      <select
                        value={settings.fastModelId || ''}
                        onChange={(e) => onUpdateSettings({ fastModelId: e.target.value || null })}
                        className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#16161b] px-2.5 py-1.5 text-[12px] text-zinc-200 focus:outline-none"
                      >
                        <option value="">None selected</option>
                        {installedModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-[11.5px] text-zinc-400">
                      Thinking Mode Model (&lt;think&gt; reasoning)
                      <select
                        value={settings.thinkingModelId || ''}
                        onChange={(e) => onUpdateSettings({ thinkingModelId: e.target.value || null })}
                        className="mt-1.5 w-full rounded-lg border border-white/[0.1] bg-[#16161b] px-2.5 py-1.5 text-[12px] text-zinc-200 focus:outline-none"
                      >
                        <option value="">Use Fast Model</option>
                        {installedModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                            {m.supportsThinking ? ' (Thinking)' : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </section>

                {/* 3. Installed Local Models */}
                {installedModels.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="text-[13px] font-medium text-zinc-200">Installed Models</h3>
                    {installedModels.map((m) => {
                      const isActive =
                        engineStatus?.running && engineStatus?.activeModelId === m.id;
                      const isLoadingThis =
                        engineStatus?.loading && engineStatus?.activeModelId === m.id;
                      return (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-[12.5px] font-medium text-zinc-200">
                              <HardDrive size={12.5} className="text-zinc-500" />
                              <span className="truncate">{m.name}</span>
                              {m.supportsThinking && (
                                <span className="rounded bg-white/[0.09] px-1.5 py-[1px] text-[9.5px] text-zinc-200">
                                  Hybrid Think
                                </span>
                              )}
                              {isActive && (
                                <span className="rounded bg-emerald-500/15 px-1.5 py-[1px] text-[9.5px] text-emerald-300">
                                  Loaded
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 truncate font-mono text-[10.5px] text-zinc-500">
                              {formatBytes(m.sizeBytes)} · {m.filePath}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {isActive || isLoadingThis ? (
                              <button
                                onClick={onStopEngine}
                                className="flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-200 hover:bg-rose-500/20"
                              >
                                {isLoadingThis && <Loader2 size={11} className="animate-spin" />}
                                Stop
                              </button>
                            ) : (
                              <button
                                onClick={() => onStartModel(m.id)}
                                className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-950 hover:bg-zinc-200"
                              >
                                Load
                              </button>
                            )}
                            <button
                              onClick={() => onRemoveModel(m.id, m.source === 'catalog')}
                              title={m.source === 'catalog' ? 'Delete downloaded GGUF' : 'Remove from list'}
                              className="rounded-lg p-1.5 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                            >
                              <Trash2 size={13.5} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </section>
                )}

                {/* 4. Curated Hugging Face GGUF Catalog */}
                <section className="space-y-2.5">
                  <h3 className="text-[13px] font-medium text-zinc-200">Curated GGUF Catalog (Hugging Face)</h3>
                  <div className="space-y-2">
                    {catalog.map((entry) => {
                      const isInstalled = installedModels.some((m) => m.catalogId === entry.id);
                      const dl = downloads[entry.id];
                      const isDl = dl && dl.status === 'downloading';

                      return (
                        <div
                          key={entry.id}
                          className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[13px] font-medium text-zinc-100">{entry.name}</span>
                                <span className="rounded bg-white/[0.06] px-1.5 py-[1px] text-[10px] text-zinc-400">
                                  {entry.sizeGB} GB
                                </span>
                                {entry.supportsThinking && (
                                  <span className="rounded bg-violet-500/15 px-1.5 py-[1px] text-[10px] text-violet-300">
                                    Fast + Think
                                  </span>
                                )}
                                {entry.recommended && (
                                  <span className="rounded bg-blue-500/15 px-1.5 py-[1px] text-[10px] text-blue-300">
                                    Recommended
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 text-[11.5px] text-zinc-400">{entry.description}</p>
                              <p className="mt-0.5 text-[10.5px] text-zinc-500">{entry.ramHint}</p>
                            </div>

                            <div className="shrink-0">
                              {isInstalled ? (
                                <span className="flex items-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5 text-[11.5px] text-emerald-300">
                                  <Check size={12} /> Installed
                                </span>
                              ) : isDl ? (
                                <button
                                  onClick={() => onCancelDownload(entry.id)}
                                  className="flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11.5px] text-rose-200 hover:bg-rose-500/20"
                                >
                                  <Loader2 size={12} className="animate-spin" />
                                  Cancel
                                </button>
                              ) : (
                                <button
                                  onClick={() => onDownloadModel(entry.id)}
                                  className="flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.06] px-2.5 py-1.5 text-[11.5px] font-medium text-zinc-100 transition hover:bg-white/[0.12]"
                                >
                                  <Download size={12} />
                                  Download
                                </button>
                              )}
                            </div>
                          </div>

                          {dl && dl.status === 'downloading' && (
                            <div className="mt-2.5 space-y-1">
                              <div className="flex justify-between text-[10.5px] text-zinc-400">
                                <span>
                                  {formatBytes(dl.receivedBytes)} / {dl.totalBytes ? formatBytes(dl.totalBytes) : '?'}
                                </span>
                                <span>
                                  {dl.totalBytes ? `${Math.round((dl.receivedBytes / dl.totalBytes) * 100)}%` : ''} ·{' '}
                                  {formatBytes(dl.speedBps)}/s
                                </span>
                              </div>
                              <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                                <div
                                  className="h-full rounded-full bg-blue-500 transition-all"
                                  style={{
                                    width: `${dl.totalBytes ? Math.min(100, Math.round((dl.receivedBytes / dl.totalBytes) * 100)) : 5}%`,
                                  }}
                                />
                              </div>
                            </div>
                          )}

                          {dl && dl.status === 'error' && (
                            <div className="mt-2 text-[11px] text-rose-300">{dl.error}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* 4b. Custom Hugging Face GGUF Download (with HTTP Range Resume!) */}
                <section className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                  <h3 className="text-[13px] font-medium text-zinc-100">Download Any Hugging Face GGUF</h3>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    Paste a full Hugging Face `.gguf` URL, or enter <span className="font-mono text-zinc-400">owner/repo</span> + filename. Downloads support automatic resume!
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      value={customRepo}
                      onChange={(e) => setCustomRepo(e.target.value)}
                      placeholder="owner/repo OR https://huggingface.co/.../model.gguf"
                      className="min-w-0 flex-1 rounded-lg border border-white/[0.1] bg-black/35 px-2.5 py-1.5 font-mono text-[11.5px] text-zinc-200 focus:outline-none"
                    />
                    <input
                      value={customFile}
                      onChange={(e) => setCustomFile(e.target.value)}
                      placeholder="filename.gguf (if repo)"
                      className="w-44 rounded-lg border border-white/[0.1] bg-black/35 px-2.5 py-1.5 font-mono text-[11.5px] text-zinc-200 focus:outline-none"
                    />
                    <button
                      onClick={() => {
                        if (!customRepo.trim()) return;
                        onDownloadCustomModel(customRepo.trim(), customFile.trim());
                        setCustomRepo('');
                        setCustomFile('');
                      }}
                      disabled={!customRepo.trim()}
                      className="flex shrink-0 items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-[11.5px] font-medium text-zinc-950 hover:bg-zinc-200 disabled:opacity-40"
                    >
                      <Download size={12} /> Pull
                    </button>
                  </div>

                  {Object.values(downloads)
                    .filter((d) => d.kind === 'model' && d.id.startsWith('hf-'))
                    .map((dl) => (
                      <div key={dl.id} className="mt-2.5 space-y-1 rounded-lg border border-white/[0.07] bg-black/25 p-2.5">
                        <div className="flex items-center justify-between text-[11px] text-zinc-300">
                          <span className="truncate font-medium">{dl.label}</span>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="text-zinc-400">
                              {dl.status === 'downloading'
                                ? `${dl.totalBytes ? `${Math.round((dl.receivedBytes / dl.totalBytes) * 100)}% · ` : ''}${formatBytes(dl.speedBps)}/s`
                                : dl.status === 'error'
                                ? dl.error || 'Error'
                                : dl.status}
                            </span>
                            {dl.status === 'downloading' && (
                              <button
                                onClick={() => onCancelDownload(dl.id)}
                                className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-200 hover:bg-rose-500/30"
                              >
                                Pause
                              </button>
                            )}
                          </div>
                        </div>
                        {dl.status === 'downloading' && dl.totalBytes > 0 && (
                          <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                            <div
                              className="h-full rounded-full bg-white transition-all"
                              style={{
                                width: `${Math.min(100, Math.round((dl.receivedBytes / dl.totalBytes) * 100))}%`,
                              }}
                            />
                          </div>
                        )}
                      </div>
                    ))}
                </section>

                {/* 5. Optional External OpenAI-Compatible Endpoint */}
                <section className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-[13px] font-medium text-zinc-200">
                        Optional External OpenAI-Compatible API
                      </h3>
                      <p className="text-[11px] text-zinc-500">
                        Not needed for standalone mode — optional fallback for remote GPUs, Ollama, LM Studio, or cloud APIs.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.externalEnabled}
                      onChange={(e) => onUpdateSettings({ externalEnabled: e.target.checked })}
                      className="h-4 w-4 accent-blue-500"
                    />
                  </div>
                  {settings.externalEnabled && (
                    <div className="mt-3 space-y-3 border-t border-white/[0.06] pt-3">
                      {/* API Auth / Endpoint Mode toggle */}
                      <div className="flex items-center justify-between">
                        <span className="text-[11.5px] text-zinc-400">Endpoint format</span>
                        <div className="flex rounded-lg border border-white/[0.1] bg-black/35 p-0.5 text-[11px]">
                          <button
                            onClick={() => {
                              setExternalTestMsg(null);
                              onUpdateSettings({ externalMode: 'openai' });
                            }}
                            className={`rounded-md px-2.5 py-1 transition ${
                              (settings.externalMode ?? 'openai') === 'openai'
                                ? 'bg-white text-zinc-950 font-medium'
                                : 'text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            Standard (Base URL)
                          </button>
                          <button
                            onClick={() => {
                              setExternalTestMsg(null);
                              onUpdateSettings({ externalMode: 'bearer' });
                            }}
                            className={`rounded-md px-2.5 py-1 transition ${
                              settings.externalMode === 'bearer'
                                ? 'bg-white text-zinc-950 font-medium'
                                : 'text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            Bearer (Invoke URL)
                          </button>
                        </div>
                      </div>

                      {settings.externalMode === 'bearer' ? (
                        <div className="grid grid-cols-2 gap-3 text-[11.5px] text-zinc-400">
                          <label className="col-span-2">
                            Invoke URL
                            <input
                              value={settings.externalInvokeUrl || ''}
                              onChange={(e) => onUpdateSettings({ externalInvokeUrl: e.target.value })}
                              placeholder="https://integrate.api.nvidia.com/v1/chat/completions"
                              className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#16161b] px-2.5 py-1.5 font-mono text-[12px] text-zinc-200 focus:outline-none"
                            />
                          </label>
                          <label>
                            Bearer API Key
                            <input
                              type="password"
                              value={settings.externalApiKey}
                              onChange={(e) => onUpdateSettings({ externalApiKey: e.target.value })}
                              placeholder="nvapi-... / sk-..."
                              className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#16161b] px-2.5 py-1.5 font-mono text-[12px] text-zinc-200 focus:outline-none"
                            />
                          </label>
                          <label>
                            Model
                            <input
                              value={settings.externalBearerModel || ''}
                              onChange={(e) => onUpdateSettings({ externalBearerModel: e.target.value })}
                              placeholder="e.g. qwen/qwen3-coder-480b-a35b-instruct"
                              className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#16161b] px-2.5 py-1.5 font-mono text-[12px] text-zinc-200 focus:outline-none"
                            />
                          </label>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-3 text-[11.5px] text-zinc-400">
                          <label>
                            Base URL
                            <input
                              value={settings.externalBaseUrl}
                              onChange={(e) => onUpdateSettings({ externalBaseUrl: e.target.value })}
                              placeholder="http://127.0.0.1:11434/v1"
                              className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#16161b] px-2.5 py-1.5 text-[12px] text-zinc-200 focus:outline-none"
                            />
                          </label>
                          <label>
                            API Key (optional)
                            <input
                              type="password"
                              value={settings.externalApiKey}
                              onChange={(e) => onUpdateSettings({ externalApiKey: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#16161b] px-2.5 py-1.5 text-[12px] text-zinc-200 focus:outline-none"
                            />
                          </label>
                          <label>
                            Fast Model ID
                            <input
                              value={settings.externalFastModel}
                              onChange={(e) => onUpdateSettings({ externalFastModel: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#16161b] px-2.5 py-1.5 text-[12px] text-zinc-200 focus:outline-none"
                            />
                          </label>
                          <label>
                            Thinking Model ID
                            <input
                              value={settings.externalThinkingModel}
                              onChange={(e) => onUpdateSettings({ externalThinkingModel: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#16161b] px-2.5 py-1.5 text-[12px] text-zinc-200 focus:outline-none"
                            />
                          </label>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="truncate font-mono text-[11px] text-zinc-400">
                          {externalTestMsg || 'Verify endpoint connectivity'}
                        </span>
                        <button
                          onClick={async () => {
                            setExternalTestMsg('Testing...');
                            const isBearer = settings.externalMode === 'bearer';
                            const res = await window.aetherity.external.test(
                              isBearer ? 'bearer' : 'openai',
                              isBearer ? settings.externalInvokeUrl || '' : settings.externalBaseUrl,
                              settings.externalApiKey,
                              isBearer ? settings.externalBearerModel : undefined
                            );
                            setExternalTestMsg(
                              res.ok
                                ? isBearer
                                  ? `Connected (Bearer OK: ${settings.externalBearerModel})`
                                  : `Connected (${res.count ?? 0} models: ${(res.sample ?? []).join(', ')})`
                                : `Failed: ${res.error}`
                            );
                          }}
                          className="shrink-0 rounded-lg border border-white/[0.12] bg-white/[0.06] px-3 py-1.5 text-[11.5px] text-zinc-100 hover:bg-white/[0.12]"
                        >
                          Test Connection
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* ENVIRONMENT — Saved SSH Hosts */}
            {activeTab === 'environment' && (
              <div className="space-y-5">
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-[13px] font-medium text-zinc-100">Saved SSH Hosts</h3>
                      <p className="text-[11.5px] text-zinc-500">
                        Uses native Windows OpenSSH (`ssh.exe`) with BatchMode key auth — great for EC2 `.pem` keys &amp; VPS servers.
                      </p>
                    </div>
                    <button
                      onClick={importSshHosts}
                      className="shrink-0 rounded-lg border border-white/[0.12] bg-white/[0.05] px-2.5 py-1.5 text-[11.5px] text-zinc-200 hover:bg-white/[0.1]"
                    >
                      Import ~/.ssh/config
                    </button>
                  </div>

                  {sshTestResult._import && (
                    <div className="text-[11px] text-zinc-400">{sshTestResult._import}</div>
                  )}

                  {/* Saved list */}
                  {settings.sshHosts.length > 0 && (
                    <div className="space-y-2">
                      {settings.sshHosts.map((h) => (
                        <div
                          key={h.id}
                          className="rounded-xl border border-white/[0.08] bg-white/[0.02] px-3.5 py-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-[12.5px] font-medium text-zinc-100">
                                <Server size={12.5} className="text-zinc-400" />
                                <span>{h.label}</span>
                                <span className="font-mono text-[11px] font-normal text-zinc-500">
                                  {h.username ? `${h.username}@` : ''}{h.host}:{h.port}
                                </span>
                              </div>
                              {h.keyPath && (
                                <div className="mt-0.5 truncate font-mono text-[10.5px] text-zinc-500">
                                  Key: {h.keyPath}
                                </div>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                onClick={() => testSshHost(h)}
                                className="rounded-md border border-white/[0.1] bg-white/[0.05] px-2 py-1 text-[11px] text-zinc-200 hover:bg-white/[0.1]"
                              >
                                Test
                              </button>
                              <button
                                onClick={() =>
                                  onUpdateSettings({
                                    sshHosts: settings.sshHosts.filter((x) => x.id !== h.id),
                                  })
                                }
                                className="rounded-md p-1 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                          {sshTestResult[h.id] && (
                            <div className="mt-1.5 truncate font-mono text-[10.5px] text-zinc-400">
                              {sshTestResult[h.id]}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add host form */}
                  <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5">
                    <div className="text-[12px] font-medium text-zinc-200">Add SSH Host</div>
                    <div className="grid grid-cols-2 gap-2.5 text-[11.5px]">
                      <input
                        value={newHost.label}
                        onChange={(e) => setNewHost((p) => ({ ...p, label: e.target.value }))}
                        placeholder="Label (e.g. prod-ec2)"
                        className="rounded-lg border border-white/[0.1] bg-black/35 px-2.5 py-1.5 text-zinc-200 focus:outline-none"
                      />
                      <input
                        value={newHost.host}
                        onChange={(e) => setNewHost((p) => ({ ...p, host: e.target.value }))}
                        placeholder="Hostname or IP"
                        className="rounded-lg border border-white/[0.1] bg-black/35 px-2.5 py-1.5 text-zinc-200 focus:outline-none"
                      />
                      <input
                        value={newHost.username}
                        onChange={(e) => setNewHost((p) => ({ ...p, username: e.target.value }))}
                        placeholder="Username (e.g. ubuntu)"
                        className="rounded-lg border border-white/[0.1] bg-black/35 px-2.5 py-1.5 text-zinc-200 focus:outline-none"
                      />
                      <input
                        value={newHost.port}
                        onChange={(e) => setNewHost((p) => ({ ...p, port: e.target.value }))}
                        placeholder="Port (22)"
                        className="rounded-lg border border-white/[0.1] bg-black/35 px-2.5 py-1.5 text-zinc-200 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        value={newHost.keyPath}
                        onChange={(e) => setNewHost((p) => ({ ...p, keyPath: e.target.value }))}
                        placeholder="Private key path (.pem / id_ed25519) — optional"
                        className="min-w-0 flex-1 rounded-lg border border-white/[0.1] bg-black/35 px-2.5 py-1.5 font-mono text-[11.5px] text-zinc-200 focus:outline-none"
                      />
                      <button
                        onClick={async () => {
                          const picked = await window.aetherity.ssh.pickKeyFile();
                          if (picked) setNewHost((p) => ({ ...p, keyPath: picked }));
                        }}
                        className="flex shrink-0 items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.05] px-2.5 py-1.5 text-[11.5px] text-zinc-200 hover:bg-white/[0.1]"
                      >
                        <KeyRound size={12} /> Browse
                      </button>
                      <button
                        onClick={addSshHost}
                        disabled={!newHost.label.trim() || !newHost.host.trim()}
                        className="flex shrink-0 items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-[11.5px] font-medium text-zinc-950 hover:bg-zinc-200 disabled:opacity-40"
                      >
                        <Plus size={12} /> Add
                      </button>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* BROWSER (matching Purav's Browser settings screenshot) */}
            {activeTab === 'browser' && (
              <div className="space-y-5">
                <section className="space-y-3">
                  <h3 className="text-[12.5px] font-medium text-zinc-200">Built-in Browser</h3>
                  <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                    <div>
                      <div className="text-[13px] text-zinc-200">Open links in</div>
                      <div className="text-[11.5px] text-zinc-500">
                        Choose where links open by default when clicked.
                      </div>
                    </div>
                    <div className="flex rounded-lg border border-white/[0.1] bg-[#16161b] p-0.5 text-[11.5px]">
                      <button
                        onClick={() => onUpdateSettings({ openLinksIn: 'external' })}
                        className={`rounded-md px-2.5 py-1 ${
                          settings.openLinksIn === 'external' ? 'bg-white/[0.12] text-white' : 'text-zinc-500'
                        }`}
                      >
                        External Browser
                      </button>
                      <button
                        onClick={() => onUpdateSettings({ openLinksIn: 'builtin' })}
                        className={`rounded-md px-2.5 py-1 ${
                          settings.openLinksIn === 'builtin' ? 'bg-white/[0.12] text-white' : 'text-zinc-500'
                        }`}
                      >
                        Built-in Browser
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                    <div className="min-w-0 pr-4">
                      <div className="text-[13px] text-zinc-200">Download location</div>
                      <div className="truncate font-mono text-[11.5px] text-zinc-500">
                        {settings.downloadLocation}
                      </div>
                    </div>
                    <button
                      onClick={async () => {
                        const folder = await window.aetherity.dialog.pickFolder();
                        if (folder) onUpdateSettings({ downloadLocation: folder });
                      }}
                      className="rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 py-1.5 text-[12px] text-zinc-200 hover:bg-white/[0.1]"
                    >
                      Change...
                    </button>
                  </div>
                </section>

                <section className="space-y-3 border-t border-white/[0.06] pt-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-[12.5px] font-medium text-zinc-200">Browser Subagent Actuation Rules</h3>
                      <p className="text-[11.5px] text-zinc-500">
                        Runs directly inside the built-in Chromium Web tab — no separate browser install needed.
                      </p>
                    </div>
                    <label className="flex items-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 py-1 text-[11.5px] text-zinc-200">
                      <input
                        type="checkbox"
                        checked={settings.browserAllowAll}
                        onChange={(e) => onUpdateSettings({ browserAllowAll: e.target.checked })}
                        className="accent-white"
                      />
                      Allow all sites
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {/* Allowed URLs */}
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                      <div className="mb-2 text-[11.5px] font-medium text-zinc-200">Allowed domains</div>
                      <div className="mb-2 flex gap-1.5">
                        <input
                          value={newAllowRule}
                          onChange={(e) => setNewAllowRule(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && newAllowRule.trim()) {
                              onUpdateSettings({ allowedUrls: [...settings.allowedUrls, newAllowRule.trim()] });
                              setNewAllowRule('');
                            }
                          }}
                          placeholder="e.g. docs.rs"
                          className="min-w-0 flex-1 rounded-md border border-white/[0.1] bg-black/35 px-2 py-1 font-mono text-[11px] text-zinc-200 focus:outline-none"
                        />
                        <button
                          onClick={() => {
                            if (!newAllowRule.trim()) return;
                            onUpdateSettings({ allowedUrls: [...settings.allowedUrls, newAllowRule.trim()] });
                            setNewAllowRule('');
                          }}
                          className="rounded-md bg-white/[0.1] px-2 text-[11px] text-white hover:bg-white/[0.18]"
                        >
                          Add
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {settings.allowedUrls.map((u) => (
                          <span
                            key={u}
                            className="inline-flex items-center gap-1 rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10.5px] text-zinc-200"
                          >
                            {u}
                            <button
                              onClick={() =>
                                onUpdateSettings({
                                  allowedUrls: settings.allowedUrls.filter((x) => x !== u),
                                })
                              }
                              className="text-zinc-500 hover:text-white"
                            >
                              <X size={10} />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Denied URLs */}
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                      <div className="mb-2 text-[11.5px] font-medium text-zinc-200">Denied domains</div>
                      <div className="mb-2 flex gap-1.5">
                        <input
                          value={newDenyRule}
                          onChange={(e) => setNewDenyRule(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && newDenyRule.trim()) {
                              onUpdateSettings({ deniedUrls: [...settings.deniedUrls, newDenyRule.trim()] });
                              setNewDenyRule('');
                            }
                          }}
                          placeholder="e.g. bank.com"
                          className="min-w-0 flex-1 rounded-md border border-white/[0.1] bg-black/35 px-2 py-1 font-mono text-[11px] text-zinc-200 focus:outline-none"
                        />
                        <button
                          onClick={() => {
                            if (!newDenyRule.trim()) return;
                            onUpdateSettings({ deniedUrls: [...settings.deniedUrls, newDenyRule.trim()] });
                            setNewDenyRule('');
                          }}
                          className="rounded-md bg-white/[0.1] px-2 text-[11px] text-white hover:bg-white/[0.18]"
                        >
                          Add
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {settings.deniedUrls.length === 0 ? (
                          <span className="text-[10.5px] text-zinc-600">No denied sites.</span>
                        ) : (
                          settings.deniedUrls.map((u) => (
                            <span
                              key={u}
                              className="inline-flex items-center gap-1 rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10.5px] text-rose-200"
                            >
                              {u}
                              <button
                                onClick={() =>
                                  onUpdateSettings({
                                    deniedUrls: settings.deniedUrls.filter((x) => x !== u),
                                  })
                                }
                                className="text-rose-300/70 hover:text-white"
                              >
                                <X size={10} />
                              </button>
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* CONVERSATIONS */}
            {activeTab === 'conversations' && (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                <div className="text-[13px] font-medium text-zinc-200">Local History</div>
                <p className="mt-1 text-[12px] text-zinc-500">
                  {conversationCount} conversation{conversationCount === 1 ? '' : 's'} stored locally on this computer
                  with full edit checkpoints. Zero telemetry, zero cloud sync.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
