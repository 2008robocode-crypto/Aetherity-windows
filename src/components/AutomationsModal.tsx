import React, { useState } from 'react';
import { Clock, Play, Plus, Trash2, X } from 'lucide-react';
import { AutomationTask } from '../types';

interface AutomationsModalProps {
  automations: AutomationTask[];
  activeProjectPath: string | null;
  onClose: () => void;
  onSave: (next: AutomationTask[]) => void;
  onRunNow: (task: AutomationTask) => void;
}

export const AutomationsModal: React.FC<AutomationsModalProps> = ({
  automations,
  activeProjectPath,
  onClose,
  onSave,
  onRunNow,
}) => {
  const [name, setName] = useState('');
  const [prompt, setPrompt] = useState('');
  const [intervalMinutes, setIntervalMinutes] = useState(60);

  const addTask = () => {
    if (!name.trim() || !prompt.trim()) return;
    const task: AutomationTask = {
      id: `auto-${Date.now()}`,
      name: name.trim(),
      prompt: prompt.trim(),
      intervalMinutes,
      projectPath: activeProjectPath,
      enabled: true,
      lastRunAt: null,
    };
    onSave([task, ...automations]);
    setName('');
    setPrompt('');
  };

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
              <Clock size={15} />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-white">Automations</h2>
              <p className="text-[12px] text-zinc-400">
                Recurring local agent tasks — run on schedule while Aetherity is open or trigger manually.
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

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {/* Create automation form */}
          <div className="space-y-2.5 rounded-2xl border border-white/[0.1] bg-white/[0.03] p-4">
            <div className="text-[12.5px] font-medium text-zinc-100">New Automation</div>
            <div className="grid grid-cols-3 gap-2.5">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Task name (e.g. Daily repo check)"
                className="col-span-2 rounded-lg border border-white/[0.1] bg-black/35 px-3 py-1.5 text-[12.5px] text-zinc-100 placeholder:text-zinc-500 focus:border-white/30 focus:outline-none"
              />
              <select
                value={intervalMinutes}
                onChange={(e) => setIntervalMinutes(Number(e.target.value))}
                className="rounded-lg border border-white/[0.1] bg-[#141418] px-2.5 py-1.5 text-[12px] text-zinc-200 focus:outline-none"
              >
                <option value={15}>Every 15 min</option>
                <option value={60}>Every hour</option>
                <option value={360}>Every 6 hours</option>
                <option value={1440}>Daily</option>
              </select>
            </div>
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Prompt to execute (e.g. Check git status and summarize uncommitted changes)"
              className="w-full resize-none rounded-lg border border-white/[0.1] bg-black/35 px-3 py-2 text-[12.5px] text-zinc-100 placeholder:text-zinc-500 focus:border-white/30 focus:outline-none"
            />
            <div className="flex items-center justify-between">
              <span className="truncate font-mono text-[10.5px] text-zinc-500">
                Workspace: {activeProjectPath || 'None (global)'}
              </span>
              <button
                onClick={addTask}
                disabled={!name.trim() || !prompt.trim()}
                className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-[12px] font-medium text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-40"
              >
                <Plus size={13} />
                Create Task
              </button>
            </div>
          </div>

          {/* Saved automations */}
          {automations.length === 0 ? (
            <div className="py-6 text-center text-[12.5px] text-zinc-500">
              No automations yet. Create one above to run prompts on demand or on a timer.
            </div>
          ) : (
            <div className="space-y-2">
              {automations.map((task) => (
                <div
                  key={task.id}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-white/[0.09] bg-black/25 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-medium text-zinc-100">{task.name}</span>
                      <span className="rounded bg-white/[0.08] px-1.5 py-[1px] text-[10px] text-zinc-300">
                        {task.intervalMinutes >= 1440
                          ? 'Daily'
                          : task.intervalMinutes >= 60
                          ? `Every ${task.intervalMinutes / 60}h`
                          : `Every ${task.intervalMinutes}m`}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[12px] text-zinc-400">{task.prompt}</p>
                    <div className="mt-1 font-mono text-[10.5px] text-zinc-500">
                      {task.lastRunAt
                        ? `Last run: ${new Date(task.lastRunAt).toLocaleString()}`
                        : 'Never run yet'}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      onClick={() => onRunNow(task)}
                      title="Run now"
                      className="flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-zinc-950 hover:bg-zinc-200"
                    >
                      <Play size={11} fill="currentColor" />
                      Run
                    </button>
                    <label className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2 py-1.5 text-[11px] text-zinc-300">
                      <input
                        type="checkbox"
                        checked={task.enabled}
                        onChange={(e) =>
                          onSave(
                            automations.map((a) =>
                              a.id === task.id ? { ...a, enabled: e.target.checked } : a
                            )
                          )
                        }
                        className="accent-white"
                      />
                      On
                    </label>
                    <button
                      onClick={() => onSave(automations.filter((a) => a.id !== task.id))}
                      title="Delete automation"
                      className="rounded-lg p-1.5 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
