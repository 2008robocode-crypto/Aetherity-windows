import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertCircle,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileCode2,
  FilePlus2,
  FolderPlus,
  Globe,
  Loader2,
  RotateCcw,
  Search,
  Server,
  TerminalSquare,
  Trash2,
  X,
} from 'lucide-react';
import { ChatMessage, FileDiffCheckpoint, ToolCallRecord } from '../types';
import { DiffViewer } from './DiffViewer';

interface ChatViewProps {
  messages: ChatMessage[];
  checkpoints: FileDiffCheckpoint[];
  statusText: string | null;
  onApproveTool: (toolCallId: string, approved: boolean) => void;
  onRevertCheckpoint: (checkpointId: string) => void;
  onRetryPrompt?: (prompt: string, mentions?: string[]) => void;
}

const CodeBlock: React.FC<{ className?: string; children?: React.ReactNode }> = ({
  className,
  children,
}) => {
  const [copied, setCopied] = useState(false);
  const code = String(children ?? '').replace(/\n$/, '');
  const lang = className?.replace('language-', '') || 'text';

  return (
    <div className="my-2.5 overflow-hidden rounded-xl border border-white/[0.08] bg-[#0b0b0f]">
      <div className="flex items-center justify-between border-b border-white/[0.06] bg-white/[0.02] px-3 py-1.5 text-[11px] text-zinc-500">
        <span className="font-mono">{lang}</span>
        <button
          onClick={() => {
            navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="flex items-center gap-1 rounded px-1.5 py-0.5 transition hover:bg-white/[0.07] hover:text-zinc-200"
        >
          {copied ? <Check size={11} className="text-emerald-400" /> : <Copy size={11} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[12px] leading-relaxed text-zinc-200">
        <code>{code}</code>
      </pre>
    </div>
  );
};

const ThoughtDrawer: React.FC<{ thinking: string; isStreaming?: boolean }> = ({
  thinking,
  isStreaming,
}) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="mb-2.5 overflow-hidden rounded-xl border border-violet-500/20 bg-violet-500/[0.04]">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2 text-left text-[12px] text-violet-200/90 transition hover:bg-violet-500/[0.06]"
      >
        <span className="flex items-center gap-1.5">
          {isStreaming ? (
            <Loader2 size={12.5} className="animate-spin text-violet-400" />
          ) : (
            <Brain size={12.5} className="text-violet-400" />
          )}
          <span className="font-medium">{isStreaming ? 'Thinking...' : 'Thought process'}</span>
        </span>
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
      </button>
      {open && (
        <div className="max-h-60 overflow-y-auto whitespace-pre-wrap border-t border-violet-500/15 px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-zinc-400">
          {thinking}
        </div>
      )}
    </div>
  );
};

const ToolChip: React.FC<{
  tc: ToolCallRecord;
  checkpoint?: FileDiffCheckpoint;
  onApprove: (id: string, approved: boolean) => void;
  onRevert: (cpId: string) => void;
}> = ({ tc, checkpoint, onApprove, onRevert }) => {
  const [diffOpen, setDiffOpen] = useState(tc.status === 'pending');

  useEffect(() => {
    if (tc.status === 'pending') setDiffOpen(true);
  }, [tc.status]);

  const icon = (() => {
    switch (tc.name) {
      case 'write_file':
        return <FilePlus2 size={12.5} className="text-emerald-400" />;
      case 'edit_file':
        return <FileCode2 size={12.5} className="text-blue-400" />;
      case 'create_folder':
        return <FolderPlus size={12.5} className="text-amber-400" />;
      case 'delete_file':
        return <Trash2 size={12.5} className="text-rose-400" />;
      case 'search_text':
        return <Search size={12.5} className="text-zinc-400" />;
      case 'run_command':
        return <TerminalSquare size={12.5} className="text-zinc-200" />;
      case 'ssh_exec':
        return <Server size={12.5} className="text-zinc-200" />;
      case 'browser_open':
      case 'browser_read':
      case 'browser_click':
      case 'browser_type':
      case 'browser_screenshot':
        return <Globe size={12.5} className="text-zinc-200" />;
      default:
        return <FileCode2 size={12.5} className="text-zinc-400" />;
    }
  })();

  const hasDiff = Boolean(checkpoint?.diffText || tc.previewDiff);
  const isCmdApproval =
    tc.status === 'pending' && (tc.previewAction === 'command' || tc.previewAction === 'ssh');

  return (
    <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.02]">
      <div
        onClick={() => hasDiff && setDiffOpen((v) => !v)}
        className={`flex items-center justify-between gap-2 px-3 py-2 text-[12px] ${
          hasDiff ? 'cursor-pointer hover:bg-white/[0.04]' : ''
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          {tc.status === 'running' ? (
            <Loader2 size={12.5} className="shrink-0 animate-spin text-blue-400" />
          ) : tc.status === 'error' ? (
            <AlertCircle size={12.5} className="shrink-0 text-rose-400" />
          ) : (
            icon
          )}
          <span className="truncate font-mono text-[11.5px] text-zinc-200">
            {tc.summary || tc.name}
          </span>
          {checkpoint && !checkpoint.reverted && (checkpoint.additions > 0 || checkpoint.deletions > 0) && (
            <span className="shrink-0 font-mono text-[10.5px]">
              <span className="text-emerald-400">+{checkpoint.additions}</span>{' '}
              <span className="text-rose-400">-{checkpoint.deletions}</span>
            </span>
          )}
          {checkpoint?.reverted && (
            <span className="shrink-0 rounded bg-zinc-700/60 px-1.5 py-[1px] text-[10px] text-zinc-400">
              Reverted
            </span>
          )}
          {tc.status === 'rejected' && (
            <span className="shrink-0 rounded bg-rose-500/15 px-1.5 py-[1px] text-[10px] text-rose-300">
              Declined
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {checkpoint && !checkpoint.reverted && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onRevert(checkpoint.id);
              }}
              title="Undo this change"
              className="flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10.5px] text-zinc-300 transition hover:bg-white/[0.1]"
            >
              <RotateCcw size={10} />
              Undo
            </button>
          )}
          {hasDiff && (
            <span className="text-zinc-500">
              {diffOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </span>
          )}
        </div>
      </div>

      {tc.status === 'error' && tc.error && (
        <div className="border-t border-white/[0.06] bg-rose-500/[0.07] px-3 py-1.5 text-[11.5px] text-rose-300">
          {tc.error}
        </div>
      )}

      {diffOpen && hasDiff && (
        <div className="border-t border-white/[0.06] p-2">
          <DiffViewer diffText={checkpoint?.diffText || tc.previewDiff || ''} maxHeight={260} />
        </div>
      )}

      {tc.screenshotDataUrl && (
        <div className="border-t border-white/[0.07] p-2">
          <img
            src={tc.screenshotDataUrl}
            alt="Browser capture"
            className="max-h-72 w-full rounded-lg border border-white/[0.1] object-contain"
          />
        </div>
      )}

      {isCmdApproval && (
        <div className="border-t border-white/[0.08] bg-black/40 px-3 py-2 font-mono text-[11.5px] text-zinc-100">
          <div className="mb-1 text-[10px] uppercase tracking-wider text-zinc-500">
            {tc.previewAction === 'ssh' ? `SSH Host: ${tc.previewTarget}` : `PowerShell · ${tc.previewTarget}`}
          </div>
          <pre className="whitespace-pre-wrap break-all">{tc.previewCommand}</pre>
        </div>
      )}

      {tc.status === 'pending' && (
        <div className="flex items-center justify-between gap-2 border-t border-white/[0.12] bg-white/[0.05] px-3 py-2">
          <span className="text-[11.5px] text-zinc-200">
            {tc.previewAction === 'ssh'
              ? `Allow remote SSH command on ${tc.previewTarget}?`
              : tc.previewAction === 'command'
              ? 'Allow PowerShell command execution?'
              : (
                <>
                  Approval required before modifying{' '}
                  <span className="font-mono">{tc.previewPath || 'file'}</span>
                </>
              )}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onApprove(tc.id, false)}
              className="flex items-center gap-1 rounded-lg border border-white/[0.12] bg-white/[0.05] px-2.5 py-1 text-[11.5px] text-zinc-300 hover:bg-white/[0.12]"
            >
              <X size={12} />
              Reject
            </button>
            <button
              onClick={() => onApprove(tc.id, true)}
              className="flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11.5px] font-medium text-zinc-950 hover:bg-zinc-200"
            >
              <Check size={12} />
              Approve
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const ChatView: React.FC<ChatViewProps> = ({
  messages,
  checkpoints,
  statusText,
  onApproveTool,
  onRevertCheckpoint,
  onRetryPrompt,
}) => {
  const endRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyText = (id: string, content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1400);
  };

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, statusText]);

  const cpMap = new Map(checkpoints.map((c) => [c.id, c]));

  return (
    <div className="flex-1 overflow-y-auto px-4 pt-6">
      <div className="mx-auto w-full max-w-[740px] space-y-6 pb-6">
        {messages.map((msg) => {
          if (msg.role === 'user') {
            return (
              <div key={msg.id} className="group flex flex-col items-end">
                {msg.mentions && msg.mentions.length > 0 && (
                  <div className="mb-1 flex flex-wrap justify-end gap-1">
                    {msg.mentions.map((m) => (
                      <span
                        key={m}
                        className="rounded border border-white/15 bg-white/[0.06] px-1.5 py-[1px] font-mono text-[10px] text-zinc-300"
                      >
                        @{m}
                      </span>
                    ))}
                  </div>
                )}
                <div className="max-w-[82%] whitespace-pre-wrap rounded-2xl border border-white/[0.1] bg-white/[0.06] px-4 py-2.5 text-[13.5px] leading-relaxed text-zinc-100">
                  {msg.content}
                </div>
                <div className="mt-1 flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                  <button
                    onClick={() => copyText(msg.id, msg.content)}
                    className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
                  >
                    {copiedId === msg.id ? <Check size={10} /> : <Copy size={10} />}
                    {copiedId === msg.id ? 'Copied' : 'Copy'}
                  </button>
                  {onRetryPrompt && (
                    <button
                      onClick={() => onRetryPrompt(msg.content, msg.mentions)}
                      className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
                    >
                      <RotateCcw size={10} />
                      Re-run
                    </button>
                  )}
                </div>
              </div>
            );
          }

          return (
            <div key={msg.id} className="space-y-2.5">
              {/* Collapsible thinking drawer */}
              {msg.thinking && msg.thinking.trim().length > 0 && (
                <ThoughtDrawer thinking={msg.thinking} isStreaming={msg.isStreaming && !msg.content} />
              )}

              {/* Tool call chips & approval diffs */}
              {msg.toolCalls && msg.toolCalls.length > 0 && (
                <div className="space-y-1.5">
                  {msg.toolCalls.map((tc) => (
                    <ToolChip
                      key={tc.id}
                      tc={tc}
                      checkpoint={tc.checkpointId ? cpMap.get(tc.checkpointId) : undefined}
                      onApprove={onApproveTool}
                      onRevert={onRevertCheckpoint}
                    />
                  ))}
                </div>
              )}

              {/* Main assistant response */}
              {msg.content && (
                <div className="aether-prose text-[13.5px] text-zinc-200">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      code({ className, children, ...props }) {
                        const isBlock = Boolean(className) || String(children).includes('\n');
                        if (isBlock) {
                          return <CodeBlock className={className}>{children}</CodeBlock>;
                        }
                        return (
                          <code className={className} {...props}>
                            {children}
                          </code>
                        );
                      },
                    }}
                  >
                    {msg.content}
                  </ReactMarkdown>
                </div>
              )}

              {msg.error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.08] px-3.5 py-2.5 text-[12.5px] text-rose-200">
                  <AlertCircle size={15} className="mt-0.5 shrink-0 text-rose-400" />
                  <span>{msg.error}</span>
                </div>
              )}

              {/* Footer meta + Copy */}
              {!msg.isStreaming && (msg.modelLabel || msg.elapsedMs || msg.content) && (
                <div className="flex items-center justify-between pt-0.5 text-[10.5px] text-zinc-600">
                  <div className="flex items-center gap-2">
                    {msg.modelLabel && <span>{msg.modelLabel}</span>}
                    {msg.mode && <span className="capitalize">· {msg.mode}</span>}
                    {msg.elapsedMs && <span>· {(msg.elapsedMs / 1000).toFixed(1)}s</span>}
                  </div>
                  {msg.content && (
                    <button
                      onClick={() => copyText(msg.id, msg.content)}
                      className="flex items-center gap-1 rounded px-1.5 py-0.5 text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-200"
                    >
                      {copiedId === msg.id ? <Check size={10.5} /> : <Copy size={10.5} />}
                      {copiedId === msg.id ? 'Copied' : 'Copy'}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {statusText && (
          <div className="flex items-center gap-2 text-[12px] text-zinc-400">
            <Loader2 size={13} className="animate-spin text-blue-400" />
            <span>{statusText}</span>
          </div>
        )}

        <div ref={endRef} />
      </div>
    </div>
  );
};
