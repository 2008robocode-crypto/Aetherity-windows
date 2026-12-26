export type PermissionMode = 'turbo' | 'ask';
export type ThinkingMode = 'fast' | 'thinking';
export type InterfaceLayout = 'knowledge' | 'engineering';
export type SendKey = 'enter' | 'ctrl+enter';
export type QueueBehavior = 'queue' | 'immediate';
export type RightPaneTab = 'files' | 'changes' | 'terminal' | 'browser' | 'engine';

export interface SshHost {
  id: string;
  label: string;
  host: string;
  port: number;
  username: string;
  keyPath: string;
}

export interface CommandResult {
  exitCode: number | null;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut: boolean;
}

export interface TerminalEntry {
  id: string;
  source: 'user' | 'agent' | 'ssh';
  target: string;
  command: string;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number;
  timestamp: number;
}

export interface BrowserCommandRequest {
  requestId: string;
  action: 'open' | 'read' | 'click' | 'type' | 'screenshot';
  url?: string;
  selector?: string;
  text?: string;
  submit?: boolean;
}

export interface BrowserCommandResult {
  requestId: string;
  ok: boolean;
  data?: unknown;
  error?: string;
}

export interface AutomationTask {
  id: string;
  name: string;
  prompt: string;
  intervalMinutes: number;
  projectPath: string | null;
  enabled: boolean;
  lastRunAt: number | null;
}

export interface CustomMcpPlugin {
  id: string;
  name: string;
  command: string;
  args: string;
  enabled: boolean;
}

export interface AppSettings {
  userName: string;
  interfaceLayout: InterfaceLayout;
  permissionMode: PermissionMode;
  remotePermissionMode: PermissionMode;
  sendKey: SendKey;
  queuedMessages: QueueBehavior;
  accentColor: 'blue' | 'silver' | 'violet' | 'emerald';
  // Engine settings
  enginePort: number;
  customEnginePath: string | null;
  contextSize: number;
  gpuLayers: number;
  flashAttn: boolean;
  kvCacheQuant: 'f16' | 'q8_0' | 'q4_0';
  extraServerFlags: string;
  // Built-in plugin toggles
  pluginsEnabled: {
    workspace: boolean;
    powershell: boolean;
    ssh: boolean;
    browser: boolean;
  };
  customPlugins: CustomMcpPlugin[];
  automations: AutomationTask[];
  // Model slots
  fastModelId: string | null;
  thinkingModelId: string | null;
  thinkingMode: ThinkingMode;
  // Optional external OpenAI-compatible provider
  externalEnabled: boolean;
  externalMode: 'openai' | 'bearer';
  externalBaseUrl: string;
  externalInvokeUrl: string;
  externalApiKey: string;
  externalFastModel: string;
  externalThinkingModel: string;
  externalBearerModel: string;
  // SSH saved hosts
  sshHosts: SshHost[];
  // Browser preferences & actuation rules
  openLinksIn: 'external' | 'builtin';
  downloadLocation: string;
  allowedUrls: string[];
  deniedUrls: string[];
  browserAllowAll: boolean;
}

export interface ModelCatalogEntry {
  id: string;
  name: string;
  family: string;
  repo: string;
  filename: string;
  quant: string;
  sizeGB: number;
  ramHint: string;
  role: 'fast' | 'thinking' | 'hybrid' | 'compact';
  supportsThinking: boolean;
  recommended?: boolean;
  description: string;
}

export interface InstalledModel {
  id: string;
  name: string;
  filePath: string;
  sizeBytes: number;
  source: 'catalog' | 'local';
  catalogId?: string;
  supportsThinking: boolean;
  quant?: string;
  addedAt: number;
}

export interface DownloadProgress {
  id: string;
  label: string;
  kind: 'model' | 'engine';
  receivedBytes: number;
  totalBytes: number;
  speedBps: number;
  status: 'downloading' | 'extracting' | 'done' | 'error' | 'cancelled';
  error?: string;
}

export interface HardwareInfo {
  cpuName: string;
  totalRamGB: number;
  freeRamGB: number;
  platform: string;
}

export interface EngineStatus {
  installed: boolean;
  executablePath: string | null;
  running: boolean;
  loading: boolean;
  port: number;
  activeModelId: string | null;
  activeModelName: string | null;
  pid: number | null;
  lastError: string | null;
  logs: string[];
  hardware: HardwareInfo;
}

export interface FileEntry {
  name: string;
  path: string;
  relativePath: string;
  isDirectory: boolean;
  size?: number;
  children?: FileEntry[];
}

export interface FileDiffCheckpoint {
  id: string;
  conversationId: string;
  toolCallId: string;
  filePath: string;
  relativePath: string;
  action: 'create' | 'edit' | 'delete' | 'mkdir';
  beforeContent: string | null;
  afterContent: string | null;
  diffText: string;
  additions: number;
  deletions: number;
  reverted: boolean;
  timestamp: number;
}

export interface ToolCallRecord {
  id: string;
  name: string;
  args: Record<string, unknown>;
  status: 'pending' | 'approved' | 'rejected' | 'running' | 'done' | 'error';
  summary?: string;
  result?: string;
  error?: string;
  checkpointId?: string;
  previewDiff?: string;
  previewPath?: string;
  previewAction?: 'create' | 'edit' | 'delete' | 'mkdir' | 'command' | 'ssh';
  previewCommand?: string;
  previewTarget?: string;
  screenshotDataUrl?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  thinking?: string;
  mode?: ThinkingMode;
  modelLabel?: string;
  mentions?: string[];
  toolCalls?: ToolCallRecord[];
  timestamp: number;
  isStreaming?: boolean;
  elapsedMs?: number;
  error?: string;
}

export interface Conversation {
  id: string;
  title: string;
  projectPath: string | null;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
  checkpoints: FileDiffCheckpoint[];
}

export interface ProjectRef {
  name: string;
  path: string;
  lastOpenedAt: number;
}

export interface AgentStreamEvent {
  conversationId: string;
  messageId: string;
  type:
    | 'start'
    | 'content'
    | 'thinking'
    | 'tool_call'
    | 'tool_approval_needed'
    | 'tool_update'
    | 'checkpoint'
    | 'status'
    | 'done'
    | 'error';
  text?: string;
  modelLabel?: string;
  toolCall?: ToolCallRecord;
  checkpoint?: FileDiffCheckpoint;
  statusText?: string;
  elapsedMs?: number;
  error?: string;
}
