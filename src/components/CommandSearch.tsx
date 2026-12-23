import React, { useEffect, useRef, useState } from 'react';
import { FileText, MessageSquare, Search, X } from 'lucide-react';
import { Conversation } from '../types';

interface CommandSearchProps {
  conversations: Conversation[];
  workspaceFiles: string[];
  onClose: () => void;
  onSelectConversation: (id: string) => void;
  onPickPromptFile: (file: string) => void;
}

export const CommandSearch: React.FC<CommandSearchProps> = ({
  conversations,
  workspaceFiles,
  onClose,
  onSelectConversation,
  onPickPromptFile,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const q = query.trim().toLowerCase();
  const matchedConvs = conversations
    .filter((c) => !q || c.title.toLowerCase().includes(q))
    .slice(0, 6);
  const matchedFiles = workspaceFiles
    .filter((f) => !f.endsWith('/') && (!q || f.toLowerCase().includes(q)))
    .slice(0, 6);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 pt-[12vh] backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[520px] overflow-hidden rounded-2xl border border-white/[0.12] bg-[#121216] shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-white/[0.08] px-4 py-3">
          <Search size={15} className="text-zinc-500" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search conversations or workspace files..."
            className="flex-1 bg-transparent text-[13.5px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-200">
            <X size={15} />
          </button>
        </div>

        <div className="max-h-[360px] overflow-y-auto p-2">
          {matchedConvs.length > 0 && (
            <div className="mb-2">
              <div className="px-2.5 py-1 text-[10.5px] font-medium text-zinc-500">Conversations</div>
              {matchedConvs.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    onSelectConversation(c.id);
                    onClose();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] text-zinc-200 hover:bg-white/[0.07]"
                >
                  <MessageSquare size={13.5} className="text-zinc-500" />
                  <span className="truncate">{c.title}</span>
                </button>
              ))}
            </div>
          )}

          {matchedFiles.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10.5px] font-medium text-zinc-500">Workspace Files</div>
              {matchedFiles.map((f) => (
                <button
                  key={f}
                  onClick={() => {
                    onPickPromptFile(f);
                    onClose();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left font-mono text-[11.5px] text-zinc-300 hover:bg-white/[0.07]"
                >
                  <FileText size={13} className="text-zinc-500" />
                  <span className="truncate">{f}</span>
                </button>
              ))}
            </div>
          )}

          {matchedConvs.length === 0 && matchedFiles.length === 0 && (
            <div className="py-6 text-center text-[12.5px] text-zinc-600">No matches found.</div>
          )}
        </div>
      </div>
    </div>
  );
};
