import type { AetherityAPI } from '../electron/preload';

export type {
  AgentStreamEvent,
  AppSettings,
  AutomationTask,
  BrowserCommandRequest,
  BrowserCommandResult,
  ChatMessage,
  CommandResult,
  Conversation,
  CustomMcpPlugin,
  DownloadProgress,
  EngineStatus,
  FileDiffCheckpoint,
  FileEntry,
  HardwareInfo,
  InstalledModel,
  InterfaceLayout,
  ModelCatalogEntry,
  PermissionMode,
  ProjectRef,
  QueueBehavior,
  RightPaneTab,
  SendKey,
  SshHost,
  TerminalEntry,
  ThinkingMode,
  ToolCallRecord,
} from '../electron/types';

declare global {
  interface Window {
    aetherity: AetherityAPI;
  }
}

export function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d`;
  return `${Math.floor(days / 30)}mo`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let i = 0;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i++;
  }
  return `${val.toFixed(val >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}

export function accentClasses(accent: 'blue' | 'silver' | 'violet' | 'emerald') {
  switch (accent) {
    case 'silver':
      return { border: 'border-zinc-400/60', bg: 'bg-zinc-200/10', text: 'text-zinc-200', ring: 'ring-zinc-300/30', dot: 'bg-zinc-300' };
    case 'violet':
      return { border: 'border-violet-500/60', bg: 'bg-violet-500/10', text: 'text-violet-300', ring: 'ring-violet-500/30', dot: 'bg-violet-400' };
    case 'emerald':
      return { border: 'border-emerald-500/60', bg: 'bg-emerald-500/10', text: 'text-emerald-300', ring: 'ring-emerald-500/30', dot: 'bg-emerald-400' };
    default:
      return { border: 'border-blue-500/60', bg: 'bg-blue-500/10', text: 'text-blue-300', ring: 'ring-blue-500/30', dot: 'bg-blue-400' };
  }
}
