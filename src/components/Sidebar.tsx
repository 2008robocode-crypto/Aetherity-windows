import React from 'react';
import { Clock, LayoutGrid, Plus, Settings, Trash2 } from 'lucide-react';
import { Conversation, formatRelativeTime } from '../types';

interface SidebarProps {
  conversations: Conversation[];
  activeId: string | null;
  onNewConversation: () => void;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onOpenSettings: (tab?: string) => void;
  onNotify: (msg: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  conversations,
  activeId,
  onNewConversation,
  onSelectConversation,
  onDeleteConversation,
  onOpenSettings,
  onNotify,
}) => {
  return (
    <aside className="glass-panel flex w-[236px] shrink-0 flex-col rounded-2xl px-2.5 pb-2.5 pt-2.5">
      <button
        onClick={onNewConversation}
        className="glass-pill mb-2.5 flex w-full items-center justify-center gap-2 rounded-full px-3 py-1.5 text-[12.5px] font-medium text-white transition hover:bg-white/[0.16]"
      >
        <Plus size={14} className="text-white" />
        New Thread
      </button>

      <div className="mb-3 space-y-0.5">
        <button
          onClick={() => onNotify('Automations are planned for Aetherity v2.')}
          className="flex h-8 w-full items-center justify-between rounded-lg px-2.5 text-[12.5px] text-zinc-300 transition hover:bg-white/[0.05] hover:text-white"
        >
          <span className="flex items-center gap-2">
            <Clock size={14} className="text-zinc-400" />
            Automations
          </span>
          <span className="rounded bg-white/[0.06] px-1.5 py-[1px] text-[9.5px] text-zinc-500">v2</span>
        </button>

        <button
          onClick={() => onNotify('Plugins & MCP support are planned for Aetherity v2.')}
          className="flex h-8 w-full items-center justify-between rounded-lg px-2.5 text-[12.5px] text-zinc-300 transition hover:bg-white/[0.05] hover:text-white"
        >
          <span className="flex items-center gap-2">
            <LayoutGrid size={14} className="text-zinc-400" />
            Plugins
          </span>
          <span className="rounded bg-white/[0.06] px-1.5 py-[1px] text-[9.5px] text-zinc-500">v2</span>
        </button>
      </div>

      <div className="mb-1.5 flex items-center justify-between px-2.5">
        <span className="text-[10.5px] font-medium tracking-wide text-zinc-500">Recent</span>
        <span className="text-[10.5px] text-zinc-600">{conversations.length || ''}</span>
      </div>

      <div className="flex-1 space-y-0.5 overflow-y-auto pr-0.5">
        {conversations.length === 0 ? (
          <p className="px-2.5 py-2 text-[11.5px] text-zinc-600">No threads yet.</p>
        ) : (
          conversations.map((conv) => {
            const isActive = conv.id === activeId;
            return (
              <div
                key={conv.id}
                onClick={() => onSelectConversation(conv.id)}
                className={`group relative flex h-8 cursor-pointer items-center justify-between rounded-lg px-2.5 text-[12.5px] transition ${
                  isActive
                    ? 'bg-white/[0.09] text-white'
                    : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
                }`}
              >
                {isActive && (
                  <span className="absolute bottom-1.5 left-0 top-1.5 w-[2.5px] rounded-full bg-white" />
                )}
                <span className="truncate pr-2">{conv.title || 'New Thread'}</span>
                <div className="flex shrink-0 items-center">
                  <span className="text-[10.5px] text-zinc-600 group-hover:hidden">
                    {formatRelativeTime(conv.updatedAt)}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteConversation(conv.id);
                    }}
                    title="Delete thread"
                    className="hidden rounded p-1 text-zinc-500 hover:bg-white/[0.08] hover:text-rose-400 group-hover:flex"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="mt-2 border-t border-white/[0.08] pt-2">
        <button
          onClick={() => onOpenSettings('general')}
          className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-[12.5px] text-zinc-300 transition hover:bg-white/[0.06] hover:text-white"
        >
          <Settings size={14} className="text-zinc-400" />
          Settings
        </button>
      </div>
    </aside>
  );
};
