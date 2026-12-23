import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Minus,
  PanelLeft,
  PanelRight,
  Search,
  Square,
  Copy,
  X,
  Cpu,
} from 'lucide-react';
import { AetherityLogo } from './AetherityLogo';
import { EngineStatus } from '../types';

interface TitleBarProps {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  rightPaneOpen: boolean;
  onToggleRightPane: () => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  onOpenSearch: () => void;
  onOpenModels: () => void;
  engineStatus: EngineStatus | null;
  externalEnabled: boolean;
  isMaximized: boolean;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  sidebarOpen,
  onToggleSidebar,
  rightPaneOpen,
  onToggleRightPane,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  onOpenSearch,
  onOpenModels,
  engineStatus,
  externalEnabled,
  isMaximized,
}) => {
  const statusLabel = externalEnabled
    ? 'External API'
    : engineStatus?.loading
    ? 'Loading model...'
    : engineStatus?.running
    ? engineStatus.activeModelName?.split('(')[0].trim() || 'Engine Ready'
    : engineStatus?.installed
    ? 'Engine Idle'
    : 'Install Engine';

  const dotColor = externalEnabled
    ? 'bg-white'
    : engineStatus?.loading
    ? 'bg-zinc-300 animate-pulse'
    : engineStatus?.running
    ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.85)]'
    : engineStatus?.installed
    ? 'bg-zinc-500'
    : 'bg-zinc-200 shadow-[0_0_8px_rgba(255,255,255,0.65)]';

  return (
    <header className="app-drag glass-bar relative z-20 flex h-10 shrink-0 select-none items-center justify-between rounded-2xl px-3 text-zinc-300">
      {/* Left navigation group */}
      <div className="app-no-drag flex items-center gap-1">
        <div className="mr-2 flex items-center gap-1.5 px-1.5 text-zinc-100">
          <AetherityLogo size={19} />
          <span className="text-[13px] font-semibold tracking-tight text-white">Aetherity</span>
          <span className="rounded-md border border-white/15 bg-white/[0.06] px-1.5 py-[1px] text-[9px] font-semibold tracking-wider text-zinc-200">
            LOCAL
          </span>
        </div>

        <button
          onClick={onToggleSidebar}
          title={sidebarOpen ? 'Hide Sidebar' : 'Show Sidebar'}
          className={`flex h-7 w-7 items-center justify-center rounded-md transition hover:bg-white/[0.07] hover:text-white ${
            sidebarOpen ? 'text-zinc-200' : 'text-zinc-500'
          }`}
        >
          <PanelLeft size={15} />
        </button>

        <button
          onClick={onBack}
          disabled={!canGoBack}
          title="Back"
          className="flex h-7 w-7 items-center justify-center rounded-md transition hover:bg-white/[0.07] hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ArrowLeft size={14} />
        </button>

        <button
          onClick={onForward}
          disabled={!canGoForward}
          title="Forward"
          className="flex h-7 w-7 items-center justify-center rounded-md transition hover:bg-white/[0.07] hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ArrowRight size={14} />
        </button>

        <button
          onClick={onOpenSearch}
          title="Search conversations & files (Ctrl+K)"
          className="flex h-7 w-7 items-center justify-center rounded-md transition hover:bg-white/[0.07] hover:text-white"
        >
          <Search size={14} />
        </button>
      </div>

      {/* Right engine pill + pane toggle + window controls */}
      <div className="app-no-drag flex items-center gap-1.5">
        <button
          onClick={onOpenModels}
          title="Manage local llama.cpp Vulkan engine & models"
          className="flex h-6 items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-2.5 text-[11px] font-medium text-zinc-200 transition hover:border-white/25 hover:bg-white/[0.08]"
        >
          <span className={`h-1.5 w-1.5 rounded-full ${dotColor}`} />
          <Cpu size={11} className="text-zinc-400" />
          <span className="max-w-[150px] truncate">{statusLabel}</span>
        </button>

        <button
          onClick={onToggleRightPane}
          title={rightPaneOpen ? 'Hide Workspace Pane' : 'Show Workspace Pane'}
          className={`ml-0.5 flex h-7 w-7 items-center justify-center rounded-md transition hover:bg-white/[0.07] hover:text-white ${
            rightPaneOpen ? 'text-zinc-200' : 'text-zinc-500'
          }`}
        >
          <PanelRight size={15} />
        </button>

        <div className="mx-1 h-4 w-px bg-white/[0.09]" />

        <button
          onClick={() => window.aetherity.window.minimize()}
          title="Minimize"
          className="flex h-7 w-8 items-center justify-center rounded-md transition hover:bg-white/[0.08] hover:text-white"
        >
          <Minus size={13} />
        </button>
        <button
          onClick={() => window.aetherity.window.toggleMaximize()}
          title={isMaximized ? 'Restore' : 'Maximize'}
          className="flex h-7 w-8 items-center justify-center rounded-md transition hover:bg-white/[0.08] hover:text-white"
        >
          {isMaximized ? <Copy size={11} /> : <Square size={11} />}
        </button>
        <button
          onClick={() => window.aetherity.window.close()}
          title="Close"
          className="flex h-7 w-8 items-center justify-center rounded-md transition hover:bg-rose-500/80 hover:text-white"
        >
          <X size={14} />
        </button>
      </div>
    </header>
  );
};
