import React from 'react';
import { FolderOpen, Sparkles, Cpu, ArrowUpRight } from 'lucide-react';
import { AetherityLogo } from './AetherityLogo';

interface HomeCanvasProps {
  userName: string;
  hasEngine: boolean;
  hasModel: boolean;
  externalEnabled: boolean;
  onPickProject: () => void;
  onOpenModels: () => void;
  onQuickPrompt: (prompt: string) => void;
  hasProject: boolean;
}

export const HomeCanvas: React.FC<HomeCanvasProps> = ({
  userName,
  hasEngine,
  hasModel,
  externalEnabled,
  onPickProject,
  onOpenModels,
  onQuickPrompt,
  hasProject,
}) => {
  const ready = externalEnabled || (hasEngine && hasModel);

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 pb-8">
      {/* Centered prism identity with subtle white aura */}
      <div className="flex flex-col items-center text-center">
        <div className="relative mb-5 flex items-center justify-center">
          <div className="pointer-events-none absolute h-24 w-24 rounded-full bg-white/[0.09] blur-2xl" />
          <AetherityLogo size={64} className="relative drop-shadow-[0_0_22px_rgba(255,255,255,0.22)]" />
        </div>

        <div className="glass-pill mb-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10.5px] font-medium tracking-wider text-zinc-100 uppercase">
          <span className={`h-1.5 w-1.5 rounded-full ${ready ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]' : 'bg-zinc-200'}`} />
          {externalEnabled ? 'External Endpoint' : ready ? 'Local · Vulkan Ready' : 'Standalone Local Workspace'}
        </div>

        <h1 className="bg-gradient-to-b from-white via-zinc-100 to-zinc-400 bg-clip-text text-[28px] font-semibold tracking-tight text-transparent">
          Ready when you are, {userName}
        </h1>
        <p className="mt-1.5 max-w-[440px] text-[13px] leading-relaxed text-zinc-400">
          Edit local codebases, inspect unified diffs, and revert changes instantly — powered privately on your machine.
        </p>
      </div>

      {/* 3-card Liquid Glass quick-start grid */}
      <div className="mt-10 grid w-full max-w-[720px] grid-cols-3 gap-3.5">
        <button
          onClick={onOpenModels}
          className={`glass-card group flex flex-col justify-between rounded-2xl p-4 text-left ${
            !ready ? 'border-white/25' : ''
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <div className="glass-pill flex h-8 w-8 items-center justify-center rounded-xl text-white">
              <Cpu size={15} />
            </div>
            <ArrowUpRight size={14} className="text-zinc-500 transition group-hover:text-white" />
          </div>
          <div className="mt-4">
            <div className="text-[12.5px] font-medium text-white">
              {ready ? 'Manage Engine' : 'Setup Local Engine'}
            </div>
            <div className="mt-0.5 text-[11px] leading-snug text-zinc-300/75">
              {ready
                ? 'Switch Fast & Thinking GGUF slots or tune context.'
                : 'Install llama.cpp Vulkan & pull Qwen3-Coder 30B.'}
            </div>
          </div>
        </button>

        <button
          onClick={onPickProject}
          className="glass-card group flex flex-col justify-between rounded-2xl p-4 text-left"
        >
          <div className="flex w-full items-center justify-between">
            <div className="glass-pill flex h-8 w-8 items-center justify-center rounded-xl text-white">
              <FolderOpen size={15} />
            </div>
            <ArrowUpRight size={14} className="text-zinc-500 transition group-hover:text-white" />
          </div>
          <div className="mt-4">
            <div className="text-[12.5px] font-medium text-white">Open Workspace</div>
            <div className="mt-0.5 text-[11px] leading-snug text-zinc-300/75">
              Mount any local folder for edits, diffs &amp; Undo.
            </div>
          </div>
        </button>

        <button
          onClick={() => {
            if (!hasProject) onPickProject();
            else onQuickPrompt('Review this workspace and summarize its structure and key files.');
          }}
          className="glass-card group flex flex-col justify-between rounded-2xl p-4 text-left"
        >
          <div className="flex w-full items-center justify-between">
            <div className="glass-pill flex h-8 w-8 items-center justify-center rounded-xl text-white">
              <Sparkles size={15} />
            </div>
            <ArrowUpRight size={14} className="text-zinc-500 transition group-hover:text-white" />
          </div>
          <div className="mt-4">
            <div className="text-[12.5px] font-medium text-white">Map Codebase</div>
            <div className="mt-0.5 text-[11px] leading-snug text-zinc-300/75">
              Scan project structure and spot improvements fast.
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};
