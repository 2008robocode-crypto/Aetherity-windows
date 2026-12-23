import React, { useState } from 'react';
import { FolderCode, Globe, LayoutGrid, Plus, Server, TerminalSquare, Trash2, X } from 'lucide-react';
import { AppSettings, CustomMcpPlugin } from '../types';

interface PluginsModalProps {
  settings: AppSettings;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
}

export const PluginsModal: React.FC<PluginsModalProps> = ({
  settings,
  onClose,
  onUpdateSettings,
}) => {
  const [name, setName] = useState('');
  const [command, setCommand] = useState('');
  const [args, setArgs] = useState('');

  const enabled = settings.pluginsEnabled ?? {
    workspace: true,
    powershell: true,
    ssh: true,
    browser: true,
  };

  const toggleBuiltin = (key: keyof typeof enabled) => {
    onUpdateSettings({
      pluginsEnabled: { ...enabled, [key]: !enabled[key] },
    });
  };

  const addCustom = () => {
    if (!name.trim() || !command.trim()) return;
    const item: CustomMcpPlugin = {
      id: `mcp-${Date.now()}`,
      name: name.trim(),
      command: command.trim(),
      args: args.trim(),
      enabled: true,
    };
    onUpdateSettings({
      customPlugins: [...(settings.customPlugins ?? []), item],
    });
    setName('');
    setCommand('');
    setArgs('');
  };

  const builtins = [
    {
      key: 'workspace' as const,
      title: 'Workspace File Agent',
      desc: 'List, read, search, create, edit, diff, delete, and revert local project files.',
      icon: FolderCode,
    },
    {
      key: 'powershell' as const,
      title: 'PowerShell Runner',
      desc: 'Execute local Windows PowerShell commands with Ask / Turbo approval cards.',
      icon: TerminalSquare,
    },
    {
      key: 'ssh' as const,
      title: 'Remote SSH Executor',
      desc: 'Run remote commands on saved SSH hosts using native OpenSSH and .pem keys.',
      icon: Server,
    },
    {
      key: 'browser' as const,
      title: 'Chromium Agentic Browser',
      desc: 'Drive the embedded Web tab (open, read DOM, click, type, screenshot) under URL rules.',
      icon: Globe,
    },
  ];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-6 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-panel flex max-h-[82vh] w-full max-w-[660px] flex-col overflow-hidden rounded-3xl"
      >
        <div className="flex items-start justify-between border-b border-white/[0.08] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="glass-pill flex h-8 w-8 items-center justify-center rounded-xl text-white">
              <LayoutGrid size={15} />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-white">Plugins &amp; Tool Suites</h2>
              <p className="text-[12px] text-zinc-400">
                Toggle built-in agent capabilities live or register custom MCP server configs.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.08] hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          <section className="space-y-2">
            <div className="text-[12px] font-medium text-zinc-300">Built-in Agent Tools</div>
            <div className="grid grid-cols-1 gap-2">
              {builtins.map(({ key, title, desc, icon: Icon }) => {
                const isOn = enabled[key];
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.09] bg-black/25 px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="glass-pill flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white">
                        <Icon size={14} />
                      </div>
                      <div>
                        <div className="text-[13px] font-medium text-zinc-100">{title}</div>
                        <div className="text-[11.5px] text-zinc-400">{desc}</div>
                      </div>
                    </div>
                    <button
                      onClick={() => toggleBuiltin(key)}
                      className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] font-medium transition ${
                        isOn
                          ? 'bg-white text-zinc-950 hover:bg-zinc-200'
                          : 'border border-white/[0.14] bg-white/[0.04] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {isOn ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-2.5 border-t border-white/[0.08] pt-4">
            <div className="text-[12px] font-medium text-zinc-300">Custom MCP Servers</div>
            <div className="grid grid-cols-3 gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Name (e.g. filesystem)"
                className="rounded-lg border border-white/[0.1] bg-black/35 px-2.5 py-1.5 text-[12px] text-zinc-100 focus:outline-none"
              />
              <input
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder="Command (e.g. npx)"
                className="rounded-lg border border-white/[0.1] bg-black/35 px-2.5 py-1.5 font-mono text-[11.5px] text-zinc-100 focus:outline-none"
              />
              <div className="flex gap-1.5">
                <input
                  value={args}
                  onChange={(e) => setArgs(e.target.value)}
                  placeholder="Args..."
                  className="min-w-0 flex-1 rounded-lg border border-white/[0.1] bg-black/35 px-2.5 py-1.5 font-mono text-[11.5px] text-zinc-100 focus:outline-none"
                />
                <button
                  onClick={addCustom}
                  disabled={!name.trim() || !command.trim()}
                  className="flex shrink-0 items-center justify-center rounded-lg bg-white px-2.5 text-zinc-950 hover:bg-zinc-200 disabled:opacity-40"
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

            {(settings.customPlugins ?? []).length > 0 && (
              <div className="space-y-1.5 pt-1">
                {(settings.customPlugins ?? []).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-black/25 px-3 py-2 text-[12px]"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-zinc-100">{p.name}</span>
                      <span className="ml-2 font-mono text-[11px] text-zinc-500">
                        {p.command} {p.args}
                      </span>
                    </div>
                    <button
                      onClick={() =>
                        onUpdateSettings({
                          customPlugins: (settings.customPlugins ?? []).filter((x) => x.id !== p.id),
                        })
                      }
                      className="rounded p-1 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 size={12.5} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
