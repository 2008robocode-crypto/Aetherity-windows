import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import {
  AgentStreamEvent,
  AppSettings,
  BrowserCommandRequest,
  BrowserCommandResult,
  ChatMessage,
  Conversation,
  FileDiffCheckpoint,
  InstalledModel,
  TerminalEntry,
  ThinkingMode,
  ToolCallRecord,
} from './types';
import { EngineManager } from './engineManager';
import { PersistenceStore } from './persistence';
import {
  applyCreateFolder,
  applyDeleteFile,
  applyEditFile,
  applyWriteFile,
  flattenWorkspaceFiles,
  listWorkspaceTree,
  previewEditFile,
  previewWriteFile,
  readWorkspaceFile,
  searchWorkspaceText,
} from './workspaceAgent';
import { checkUrlAllowed, runLocalCommand, runSshCommand } from './shellRunner';

const FILE_MUTATING_TOOLS = new Set(['write_file', 'edit_file', 'create_folder', 'delete_file']);

function buildTools(
  hasProject: boolean,
  hasSshHosts: boolean,
  plugins: AppSettings['pluginsEnabled']
) {
  const tools: Array<Record<string, unknown>> = [];

  if (hasProject && plugins.workspace) {
    tools.push(
      {
        type: 'function',
        function: {
          name: 'list_files',
          description: 'List files and folders inside the active workspace directory.',
          parameters: {
            type: 'object',
            properties: {
              subDir: { type: 'string', description: 'Optional relative subdirectory (default ".")' },
            },
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'read_file',
          description: 'Read a file from the active workspace with line numbers.',
          parameters: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'Relative path inside the workspace' },
              startLine: { type: 'number', description: 'Optional 1-based start line' },
              endLine: { type: 'number', description: 'Optional 1-based end line' },
            },
            required: ['path'],
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'search_text',
          description: 'Search for a text string across all non-binary files in the workspace.',
          parameters: {
            type: 'object',
            properties: {
              query: { type: 'string', description: 'Case-insensitive text to search for' },
            },
            required: ['query'],
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'create_folder',
          description: 'Create a directory (and any parent directories) inside the workspace.',
          parameters: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'Relative folder path to create' },
            },
            required: ['path'],
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'write_file',
          description: 'Create a new file or replace an entire file inside the workspace.',
          parameters: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'Relative file path' },
              content: { type: 'string', description: 'Full file contents to write' },
            },
            required: ['path', 'content'],
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'edit_file',
          description: 'Make a surgical exact-match replacement inside an existing file.',
          parameters: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'Relative file path' },
              target: { type: 'string', description: 'Exact existing text to replace (including whitespace)' },
              replacement: { type: 'string', description: 'New replacement text' },
            },
            required: ['path', 'target', 'replacement'],
          },
        },
      },
      {
        type: 'function',
        function: {
          name: 'delete_file',
          description: 'Delete a single file inside the workspace (backed up for Undo).',
          parameters: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'Relative file path to delete' },
            },
            required: ['path'],
          },
        },
      }
    );
  }

  // Local PowerShell command execution
  if (plugins.powershell) tools.push({
    type: 'function',
    function: {
      name: 'run_command',
      description: 'Execute a Windows PowerShell command on this computer (in the active workspace if selected).',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'PowerShell command to execute' },
        },
        required: ['command'],
      },
    },
  });

  // Remote SSH execution
  if (hasSshHosts && plugins.ssh) {
    tools.push({
      type: 'function',
      function: {
        name: 'ssh_exec',
        description: 'Execute a shell command on a saved remote SSH host configured in Settings → Environment.',
        parameters: {
          type: 'object',
          properties: {
            host: { type: 'string', description: 'Saved SSH host label or hostname' },
            command: { type: 'string', description: 'Remote shell command to run' },
          },
          required: ['host', 'command'],
        },
      },
    });
  }

  // Built-in Chromium Agentic Browser tools
  if (plugins.browser) tools.push(
    {
      type: 'function',
      function: {
        name: 'browser_open',
        description: 'Open an http(s) URL OR a local HTML file path / file:// URL inside Aetherity’s built-in Chromium browser panel.',
        parameters: {
          type: 'object',
          properties: {
            url: { type: 'string', description: 'Full http://, https://, file:// URL, or local/relative path to an HTML file (e.g. index.html)' },
          },
          required: ['url'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'browser_read',
        description: 'Read the current page title, URL, visible text, and interactive elements from the built-in browser.',
        parameters: { type: 'object', properties: {} },
      },
    },
    {
      type: 'function',
      function: {
        name: 'browser_click',
        description: 'Click a visible element in the built-in browser using its numeric ref from browser_read (preferred, e.g. "12"), a CSS selector, or visible link/button text.',
        parameters: {
          type: 'object',
          properties: {
            selector: { type: 'string', description: 'Numeric ref from browser_read (preferred), CSS selector, or visible text' },
          },
          required: ['selector'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'browser_type',
        description: 'Type text into an input/textarea in the built-in browser using its numeric ref from browser_read (preferred) or CSS selector. Set submit=true to press Enter / submit the search form automatically.',
        parameters: {
          type: 'object',
          properties: {
            selector: { type: 'string', description: 'Numeric ref from browser_read (preferred) or CSS selector' },
            text: { type: 'string', description: 'Text to enter' },
            submit: { type: 'boolean', description: 'If true, presses Enter / submits the form right after typing (great for search bars)' },
          },
          required: ['selector', 'text'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'browser_screenshot',
        description: 'Capture a screenshot of the currently visible page in the built-in browser.',
        parameters: { type: 'object', properties: {} },
      },
    }
  );

  return tools;
}

interface ApiMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
}

class ThinkTagSplitter {
  private inThink = false;
  private buffer = '';

  push(chunk: string): { content: string; thinking: string } {
    this.buffer += chunk;
    let content = '';
    let thinking = '';

    while (this.buffer.length > 0) {
      if (!this.inThink) {
        const start = this.buffer.indexOf('<think>');
        if (start === -1) {
          const partial = this.partialSuffix(this.buffer, '<think>');
          content += this.buffer.slice(0, this.buffer.length - partial);
          this.buffer = this.buffer.slice(this.buffer.length - partial);
          break;
        }
        content += this.buffer.slice(0, start);
        this.buffer = this.buffer.slice(start + 7);
        this.inThink = true;
      } else {
        const end = this.buffer.indexOf('</think>');
        if (end === -1) {
          const partial = this.partialSuffix(this.buffer, '</think>');
          thinking += this.buffer.slice(0, this.buffer.length - partial);
          this.buffer = this.buffer.slice(this.buffer.length - partial);
          break;
        }
        thinking += this.buffer.slice(0, end);
        this.buffer = this.buffer.slice(end + 8);
        this.inThink = false;
      }
    }

    return { content, thinking };
  }

  flush(): { content: string; thinking: string } {
    const out = this.inThink
      ? { content: '', thinking: this.buffer }
      : { content: this.buffer, thinking: '' };
    this.buffer = '';
    return out;
  }

  private partialSuffix(text: string, tag: string): number {
    for (let len = Math.min(tag.length - 1, text.length); len > 0; len--) {
      if (text.endsWith(tag.slice(0, len))) return len;
    }
    return 0;
  }
}

export interface AgentHooks {
  onTerminalEntry: (entry: TerminalEntry) => void;
  execBrowserCommand: (req: BrowserCommandRequest) => Promise<BrowserCommandResult>;
}

export class AgentLoopManager {
  private activeAbort: AbortController | null = null;
  private pendingApprovals = new Map<string, (approved: boolean) => void>();

  constructor(
    private store: PersistenceStore,
    private engine: EngineManager,
    private hooks: AgentHooks
  ) {}

  stop(): void {
    this.activeAbort?.abort();
    for (const [, resolve] of this.pendingApprovals) {
      resolve(false);
    }
    this.pendingApprovals.clear();
  }

  resolveApproval(toolCallId: string, approved: boolean): void {
    const resolver = this.pendingApprovals.get(toolCallId);
    if (resolver) {
      this.pendingApprovals.delete(toolCallId);
      resolver(approved);
    }
  }

  private buildSystemPrompt(
    settings: AppSettings,
    projectPath: string | null,
    mode: ThinkingMode
  ): string {
    const modeNote =
      mode === 'fast'
        ? 'Mode: FAST. Be crisp, direct, and concise. Avoid rambling explanations—act with tools and summarize briefly.'
        : 'Mode: THINKING. Reason carefully before complex multi-file edits or shell actions, then execute clean changes.';

    const sshList =
      settings.sshHosts.length > 0
        ? `\nSaved SSH hosts (usable with ssh_exec): ${settings.sshHosts.map((h) => `${h.label} (${h.username ? `${h.username}@` : ''}${h.host}:${h.port})`).join(', ')}`
        : '';

    const browserNote = `\nBuilt-in Browser: ALWAYS call browser_open first, then browser_read to get numeric element ref IDs (e.g. "12"). Pass those numeric ref IDs to browser_click and browser_type (use submit=true on search inputs to press Enter automatically — don't guess CSS selectors!). For local HTML files, pass the relative/absolute path or file:// URL. NEVER write "[Completed actions: ...]" in text.`;

    if (!projectPath) {
      return [
        `You are Aetherity, a fast, precise local AI engineering agent running natively on ${settings.userName}'s Windows PC.`,
        modeNote,
        `No project folder is selected yet, so workspace file tools are disabled until the user selects a folder.`,
        `You can still use run_command (PowerShell), ssh_exec (if SSH hosts are saved), and the built-in Browser tools.`,
        sshList,
        browserNote,
      ].join('\n');
    }

    const filePreview = flattenWorkspaceFiles(projectPath, 120);
    return [
      `You are Aetherity, a fast, precise local agentic coding assistant running natively on ${settings.userName}'s Windows PC.`,
      modeNote,
      `Active Workspace: ${projectPath}`,
      `You have tools for workspace files, local PowerShell (run_command), saved SSH hosts (ssh_exec), and the built-in Chromium browser.`,
      `Rules:`,
      `- Read files before editing them. Prefer surgical edit_file replacements over rewriting entire files.`,
      `- Never fabricate file contents, command outputs, or webpage contents—always use tools.`,
      `- Keep your final summary concise and scannable.`,
      sshList,
      browserNote,
      filePreview.length > 0 ? `\nWorkspace map (truncated):\n${filePreview.join('\n')}` : '',
    ].join('\n');
  }

  private pickEndpointAndModel(
    settings: AppSettings,
    installed: InstalledModel[],
    mode: ThinkingMode
  ): {
    isExternal: boolean;
    requestUrl: string;
    apiKey: string;
    modelName: string;
    localModel?: InstalledModel;
    supportsThinking: boolean;
  } {
    if (settings.externalEnabled && settings.externalMode === 'bearer') {
      const invokeUrl = settings.externalInvokeUrl.trim();
      const modelName = settings.externalBearerModel.trim();
      if (!invokeUrl) {
        throw new Error('Configure an Invoke URL in Settings → Models → External API.');
      }
      if (!settings.externalApiKey.trim()) {
        throw new Error('Configure a Bearer API Key in Settings → Models → External API.');
      }
      if (!modelName) {
        throw new Error('Configure a Model ID in Settings → Models → External API.');
      }
      return {
        isExternal: true,
        requestUrl: invokeUrl,
        apiKey: settings.externalApiKey.trim(),
        modelName,
        supportsThinking: false,
      };
    }

    if (settings.externalEnabled && settings.externalBaseUrl.trim()) {
      const modelName =
        mode === 'thinking'
          ? settings.externalThinkingModel.trim() || settings.externalFastModel.trim()
          : settings.externalFastModel.trim() || settings.externalThinkingModel.trim();
      if (!modelName) {
        throw new Error('Configure an external model name in Settings → Models.');
      }
      return {
        isExternal: true,
        requestUrl: `${settings.externalBaseUrl.replace(/\/+$/, '')}/chat/completions`,
        apiKey: settings.externalApiKey.trim(),
        modelName,
        supportsThinking: true,
      };
    }

    const desiredId =
      mode === 'thinking'
        ? settings.thinkingModelId || settings.fastModelId
        : settings.fastModelId || settings.thinkingModelId;

    const chosen =
      installed.find((m) => m.id === desiredId) ||
      (mode === 'thinking' ? installed.find((m) => m.supportsThinking) : undefined) ||
      installed[0];

    if (!chosen) {
      throw new Error(
        'No local model installed yet. Open Settings → Models to download Qwen3-Coder 30B (or import a local .gguf file), or enable an external OpenAI-compatible URL.'
      );
    }

    return {
      isExternal: false,
      requestUrl: `http://127.0.0.1:${settings.enginePort || 18421}/v1/chat/completions`,
      apiKey: '',
      modelName: chosen.name,
      localModel: chosen,
      supportsThinking: chosen.supportsThinking,
    };
  }

  async runTurn(
    conversationId: string,
    userText: string,
    mentions: string[],
    modeOverride: ThinkingMode | undefined,
    emit: (ev: AgentStreamEvent) => void
  ): Promise<Conversation> {
    this.stop();

    const settings = this.store.getSettings();
    const mode: ThinkingMode = modeOverride ?? settings.thinkingMode ?? 'fast';
    const installed = this.store.getInstalledModels();
    const allConvs = this.store.getConversations();
    const conv = allConvs.find((c) => c.id === conversationId);
    if (!conv) throw new Error('Conversation not found.');

    const projectPath = conv.projectPath;
    const mentionContext: string[] = [];
    if (projectPath && mentions.length > 0) {
      for (const m of mentions) {
        try {
          const clean = m.replace(/^@/, '').trim();
          if (clean.endsWith('/')) {
            const tree = listWorkspaceTree(projectPath, clean, 2, 60);
            mentionContext.push(`Mentioned folder @${clean}:\n${JSON.stringify(tree, null, 2)}`);
          } else {
            const file = readWorkspaceFile(projectPath, clean, 1, 400);
            mentionContext.push(`Mentioned file @${file.relativePath}:\n${file.content}`);
          }
        } catch {
          // ignore invalid mention
        }
      }
    }

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: userText,
      mentions,
      timestamp: Date.now(),
    };
    conv.messages.push(userMsg);
    if (conv.messages.length === 1) {
      conv.title = userText.trim().slice(0, 48) || 'New Thread';
    }
    conv.updatedAt = Date.now();
    this.store.upsertConversation(conv);

    const assistantMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: '',
      thinking: '',
      mode,
      toolCalls: [],
      timestamp: Date.now(),
      isStreaming: true,
    };
    conv.messages.push(assistantMsg);

    const startedAt = Date.now();
    const abort = new AbortController();
    this.activeAbort = abort;

    try {
      const target = this.pickEndpointAndModel(settings, installed, mode);
      assistantMsg.modelLabel = target.modelName;

      emit({
        conversationId,
        messageId: assistantMsg.id,
        type: 'start',
        modelLabel: target.modelName,
      });

      if (!target.isExternal && target.localModel) {
        emit({
          conversationId,
          messageId: assistantMsg.id,
          type: 'status',
          statusText:
            this.engine.getStatus().activeModelId === target.localModel.id &&
            this.engine.getStatus().running
              ? `${target.modelName} ready`
              : `Loading ${target.modelName} on Vulkan...`,
        });
        await this.engine.startModel(
          target.localModel.filePath,
          target.localModel.id,
          target.localModel.name,
          settings
        );
      }

      const systemPrompt = this.buildSystemPrompt(settings, projectPath, mode);
      const apiMessages: ApiMessage[] = [{ role: 'system', content: systemPrompt }];

      // Build clean history and strip any old "[Completed actions: ...]" prefixes so the model never parrots them
      const historyMsgs: ApiMessage[] = [];
      for (const msg of conv.messages.slice(0, -1)) {
        if (msg.role === 'user') {
          historyMsgs.push({ role: 'user', content: msg.content });
        } else if (msg.content && msg.content.trim()) {
          const cleaned = msg.content.replace(/^\[Completed actions:[^\]]*\]\s*/i, '').trim();
          if (cleaned) historyMsgs.push({ role: 'assistant', content: cleaned });
        }
      }

      if (mentionContext.length > 0 && historyMsgs.length > 0) {
        const last = historyMsgs[historyMsgs.length - 1];
        last.content = `${last.content}\n\n---\nAttached context:\n${mentionContext.join('\n\n')}`;
      }

      // Smart context budget trimming so long threads never overflow local 16k/32k windows
      const tokenBudget = Math.max(4096, Math.floor((settings.contextSize || 16384) * 0.68));
      const estTokens = (s: string | null) => Math.ceil((s?.length ?? 0) / 3.8) + 8;
      let usedTokens = estTokens(systemPrompt) + 800; // reserve for tools schema & reply
      const keptReversed: ApiMessage[] = [];
      for (let i = historyMsgs.length - 1; i >= 0; i--) {
        const cost = estTokens(historyMsgs[i].content);
        if (keptReversed.length > 0 && usedTokens + cost > tokenBudget) break;
        keptReversed.push(historyMsgs[i]);
        usedTokens += cost;
      }
      apiMessages.push(...keptReversed.reverse());

      const tools = buildTools(
        Boolean(projectPath),
        settings.sshHosts.length > 0,
        settings.pluginsEnabled ?? { workspace: true, powershell: true, ssh: true, browser: true }
      );
      const maxSteps = 16;

      for (let step = 0; step < maxSteps; step++) {
        if (abort.signal.aborted) break;

        emit({
          conversationId,
          messageId: assistantMsg.id,
          type: 'status',
          statusText:
            step === 0
              ? mode === 'thinking'
                ? 'Thinking...'
                : 'Generating...'
              : 'Working on next step...',
        });

        const payload: Record<string, unknown> = {
          model: target.isExternal ? target.modelName : target.localModel?.id || target.modelName,
          messages: apiMessages,
          stream: true,
          temperature: mode === 'thinking' ? 0.6 : 0.45,
          top_p: mode === 'thinking' ? 0.95 : 0.85,
          frequency_penalty: 0.15,
          presence_penalty: 0.05,
          tools,
          tool_choice: 'auto',
        };

        if (!target.isExternal) {
          payload.repeat_penalty = 1.08;
        }

        if (target.supportsThinking) {
          payload.chat_template_kwargs = { enable_thinking: mode === 'thinking' };
        }

        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (target.apiKey) {
          const cleanKey = target.apiKey
            .trim()
            .replace(/^Bearer\s+/i, '')
            .replace(/^["']|["']$/g, '')
            .trim();
          if (cleanKey) headers.Authorization = `Bearer ${cleanKey}`;
        }

        const res = await fetch(target.requestUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
          signal: abort.signal,
        });

        if (!res.ok || !res.body) {
          const errText = await res.text().catch(() => '');
          throw new Error(`Model API error (${res.status}): ${errText.slice(0, 300)}`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let sseBuffer = '';
        const splitter = new ThinkTagSplitter();
        let turnContent = '';
        let repeatBreak = false;
        const assembledCalls: Array<{ id: string; name: string; arguments: string }> = [];

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true });

          const lines = sseBuffer.split(/\r?\n/);
          sseBuffer = lines.pop() ?? '';

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const dataStr = line.slice(5).trim();
            if (!dataStr || dataStr === '[DONE]') continue;

            let json: {
              choices?: Array<{
                delta?: {
                  content?: string | null;
                  reasoning_content?: string | null;
                  tool_calls?: Array<{
                    index: number;
                    id?: string;
                    function?: { name?: string; arguments?: string };
                  }>;
                };
              }>;
            };
            try {
              json = JSON.parse(dataStr);
            } catch {
              continue;
            }

            const delta = json.choices?.[0]?.delta;
            if (!delta) continue;

            if (delta.reasoning_content) {
              assistantMsg.thinking = (assistantMsg.thinking ?? '') + delta.reasoning_content;
              emit({
                conversationId,
                messageId: assistantMsg.id,
                type: 'thinking',
                text: delta.reasoning_content,
              });
            }

            if (delta.content) {
              const split = splitter.push(delta.content);
              if (split.thinking) {
                assistantMsg.thinking = (assistantMsg.thinking ?? '') + split.thinking;
                emit({
                  conversationId,
                  messageId: assistantMsg.id,
                  type: 'thinking',
                  text: split.thinking,
                });
              }
              if (split.content) {
                turnContent += split.content;
                assistantMsg.content += split.content;
                emit({
                  conversationId,
                  messageId: assistantMsg.id,
                  type: 'content',
                  text: split.content,
                });

                // Guard against degenerate local-model repetition loops
                if (turnContent.length > 260) {
                  const tailChunk = turnContent.slice(-90);
                  const prevOccurrences = turnContent.slice(0, -90).split(tailChunk).length - 1;
                  if (prevOccurrences >= 2) {
                    repeatBreak = true;
                    break;
                  }
                }
              }
            }

            if (delta.tool_calls) {
              for (const tc of delta.tool_calls) {
                const idx = tc.index ?? 0;
                if (!assembledCalls[idx]) {
                  assembledCalls[idx] = {
                    id: tc.id || `call_${crypto.randomUUID().slice(0, 8)}`,
                    name: '',
                    arguments: '',
                  };
                }
                if (tc.id) assembledCalls[idx].id = tc.id;
                if (tc.function?.name) assembledCalls[idx].name += tc.function.name;
                if (tc.function?.arguments) assembledCalls[idx].arguments += tc.function.arguments;
              }
            }
            if (repeatBreak) break;
          }
          if (repeatBreak) break;
        }

        if (repeatBreak) {
          try {
            await reader.cancel();
          } catch {
            // ignore
          }
          const note = '\n\n*(Stopped repetitive output loop.)*';
          assistantMsg.content += note;
          emit({ conversationId, messageId: assistantMsg.id, type: 'content', text: note });
          break;
        }

        const tail = splitter.flush();
        if (tail.thinking) {
          assistantMsg.thinking = (assistantMsg.thinking ?? '') + tail.thinking;
          emit({ conversationId, messageId: assistantMsg.id, type: 'thinking', text: tail.thinking });
        }
        if (tail.content) {
          turnContent += tail.content;
          assistantMsg.content += tail.content;
          emit({ conversationId, messageId: assistantMsg.id, type: 'content', text: tail.content });
        }

        const validCalls = assembledCalls.filter((c) => c && c.name);
        if (validCalls.length === 0) break;

        apiMessages.push({
          role: 'assistant',
          content: turnContent || null,
          tool_calls: validCalls.map((c) => ({
            id: c.id,
            type: 'function',
            function: { name: c.name, arguments: c.arguments || '{}' },
          })),
        });

        for (const call of validCalls) {
          if (abort.signal.aborted) break;

          let parsedArgs: Record<string, unknown> = {};
          try {
            parsedArgs = call.arguments ? (JSON.parse(call.arguments) as Record<string, unknown>) : {};
          } catch {
            parsedArgs = {};
          }

          const record: ToolCallRecord = {
            id: call.id,
            name: call.name,
            args: parsedArgs,
            status: 'running',
            summary: summarizeTool(call.name, parsedArgs),
          };
          assistantMsg.toolCalls = [...(assistantMsg.toolCalls ?? []), record];
          emit({
            conversationId,
            messageId: assistantMsg.id,
            type: 'tool_call',
            toolCall: { ...record },
          });

          // Approval gate for file mutations, local commands, and remote SSH
          const latestSettings = this.store.getSettings();
          const needsFileApproval =
            FILE_MUTATING_TOOLS.has(call.name) && latestSettings.permissionMode === 'ask';
          const needsCmdApproval =
            call.name === 'run_command' && latestSettings.permissionMode === 'ask';
          const needsSshApproval =
            call.name === 'ssh_exec' && latestSettings.remotePermissionMode === 'ask';

          if (needsFileApproval && projectPath) {
            try {
              const preview = buildToolPreview(projectPath, call.name, parsedArgs);
              record.previewDiff = preview.diffText;
              record.previewPath = preview.path;
              record.previewAction = preview.action;
            } catch (err) {
              record.status = 'error';
              record.error = err instanceof Error ? err.message : String(err);
              emit({ conversationId, messageId: assistantMsg.id, type: 'tool_update', toolCall: { ...record } });
              apiMessages.push({
                role: 'tool',
                tool_call_id: call.id,
                content: JSON.stringify({ error: record.error }),
              });
              continue;
            }
          } else if (needsCmdApproval) {
            record.previewAction = 'command';
            record.previewCommand = String(parsedArgs.command ?? '');
            record.previewTarget = projectPath || 'This computer';
          } else if (needsSshApproval) {
            record.previewAction = 'ssh';
            record.previewCommand = String(parsedArgs.command ?? '');
            record.previewTarget = String(parsedArgs.host ?? 'remote');
          }

          if (needsFileApproval || needsCmdApproval || needsSshApproval) {
            record.status = 'pending';
            emit({
              conversationId,
              messageId: assistantMsg.id,
              type: 'tool_approval_needed',
              toolCall: { ...record },
            });

            const approved = await new Promise<boolean>((resolve) => {
              this.pendingApprovals.set(call.id, resolve);
            });

            if (!approved) {
              record.status = 'rejected';
              record.result = 'User rejected this action.';
              emit({ conversationId, messageId: assistantMsg.id, type: 'tool_update', toolCall: { ...record } });
              apiMessages.push({
                role: 'tool',
                tool_call_id: call.id,
                content: JSON.stringify({ rejected: true, reason: 'User declined this action.' }),
              });
              continue;
            }

            record.status = 'running';
            emit({ conversationId, messageId: assistantMsg.id, type: 'tool_update', toolCall: { ...record } });
          }

          try {
            const outcome = await this.executeAnyTool(
              latestSettings,
              projectPath,
              call.name,
              parsedArgs,
              conversationId,
              call.id
            );
            record.status = 'done';
            record.result = outcome.toolOutput;
            if (outcome.screenshotDataUrl) {
              record.screenshotDataUrl = outcome.screenshotDataUrl;
            }
            if (outcome.checkpoint) {
              record.checkpointId = outcome.checkpoint.id;
              conv.checkpoints.push(outcome.checkpoint);
              emit({
                conversationId,
                messageId: assistantMsg.id,
                type: 'checkpoint',
                checkpoint: outcome.checkpoint,
              });
            }
            emit({ conversationId, messageId: assistantMsg.id, type: 'tool_update', toolCall: { ...record } });
            apiMessages.push({
              role: 'tool',
              tool_call_id: call.id,
              content: outcome.toolOutput,
            });
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            record.status = 'error';
            record.error = msg;
            emit({ conversationId, messageId: assistantMsg.id, type: 'tool_update', toolCall: { ...record } });
            apiMessages.push({
              role: 'tool',
              tool_call_id: call.id,
              content: JSON.stringify({ error: msg }),
            });
          }
        }
      }

      assistantMsg.isStreaming = false;
      assistantMsg.elapsedMs = Date.now() - startedAt;
      conv.updatedAt = Date.now();
      this.store.upsertConversation(conv);

      emit({
        conversationId,
        messageId: assistantMsg.id,
        type: 'done',
        elapsedMs: assistantMsg.elapsedMs,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      assistantMsg.isStreaming = false;
      assistantMsg.elapsedMs = Date.now() - startedAt;
      if (abort.signal.aborted || msg.toLowerCase().includes('abort')) {
        if (!assistantMsg.content) assistantMsg.content = '*Generation stopped.*';
        emit({ conversationId, messageId: assistantMsg.id, type: 'done', elapsedMs: assistantMsg.elapsedMs });
      } else {
        assistantMsg.error = msg;
        emit({ conversationId, messageId: assistantMsg.id, type: 'error', error: msg });
      }
      conv.updatedAt = Date.now();
      this.store.upsertConversation(conv);
    } finally {
      if (this.activeAbort === abort) {
        this.activeAbort = null;
      }
    }

    return conv;
  }

  private async executeAnyTool(
    settings: AppSettings,
    projectPath: string | null,
    name: string,
    args: Record<string, unknown>,
    conversationId: string,
    toolCallId: string
  ): Promise<{ toolOutput: string; checkpoint?: FileDiffCheckpoint; screenshotDataUrl?: string }> {
    // 1. Local PowerShell
    if (name === 'run_command') {
      const command = String(args.command ?? '').trim();
      if (!command) throw new Error('Empty command.');
      const res = await runLocalCommand(command, projectPath);
      this.hooks.onTerminalEntry({
        id: crypto.randomUUID(),
        source: 'agent',
        target: projectPath || 'PowerShell',
        command,
        stdout: res.stdout,
        stderr: res.stderr,
        exitCode: res.exitCode,
        durationMs: res.durationMs,
        timestamp: Date.now(),
      });
      return { toolOutput: JSON.stringify(res) };
    }

    // 2. Remote SSH
    if (name === 'ssh_exec') {
      const hostKey = String(args.host ?? '').trim();
      const command = String(args.command ?? '').trim();
      const matched = settings.sshHosts.find(
        (h) =>
          h.label.toLowerCase() === hostKey.toLowerCase() ||
          h.host.toLowerCase() === hostKey.toLowerCase() ||
          h.id === hostKey
      );
      if (!matched) {
        throw new Error(
          `SSH host "${hostKey}" not found. Add it in Settings → Environment first.`
        );
      }
      const res = await runSshCommand(matched, command);
      this.hooks.onTerminalEntry({
        id: crypto.randomUUID(),
        source: 'ssh',
        target: matched.label,
        command,
        stdout: res.stdout,
        stderr: res.stderr,
        exitCode: res.exitCode,
        durationMs: res.durationMs,
        timestamp: Date.now(),
      });
      return { toolOutput: JSON.stringify({ host: matched.label, ...res }) };
    }

    // 3. Built-in Agentic Browser
    if (name.startsWith('browser_')) {
      const requestId = crypto.randomUUID();
      if (name === 'browser_open') {
        const rawInput = String(args.url ?? '').trim();
        let url = rawInput;

        if (/^file:\/\//i.test(rawInput)) {
          url = rawInput;
        } else if (
          /^[a-zA-Z]:[\\/]/.test(rawInput) ||
          rawInput.toLowerCase().endsWith('.html') ||
          rawInput.toLowerCase().endsWith('.htm')
        ) {
          const candidate =
            projectPath && !path.isAbsolute(rawInput)
              ? path.resolve(projectPath, rawInput)
              : path.resolve(rawInput);
          if (fs.existsSync(candidate)) {
            url = pathToFileURL(candidate).href;
          } else if (!/^https?:\/\//i.test(rawInput)) {
            throw new Error(`Local HTML file not found: ${candidate}`);
          }
        } else if (!/^https?:\/\//i.test(rawInput)) {
          url = `https://${rawInput}`;
        }

        const check = checkUrlAllowed(
          url,
          settings.allowedUrls,
          settings.deniedUrls,
          settings.browserAllowAll
        );
        if (!check.ok) throw new Error(check.reason || 'URL blocked by Browser rules.');

        const res = await this.hooks.execBrowserCommand({ requestId, action: 'open', url });
        if (!res.ok) throw new Error(res.error || 'Browser failed to open URL.');
        return { toolOutput: JSON.stringify(res.data ?? { ok: true, url }) };
      }

      if (name === 'browser_read') {
        const res = await this.hooks.execBrowserCommand({ requestId, action: 'read' });
        if (!res.ok) throw new Error(res.error || 'Browser failed to read page.');
        return { toolOutput: JSON.stringify(res.data ?? {}) };
      }

      if (name === 'browser_click') {
        const res = await this.hooks.execBrowserCommand({
          requestId,
          action: 'click',
          selector: String(args.selector ?? ''),
        });
        if (!res.ok) throw new Error(res.error || 'Browser click failed.');
        return { toolOutput: JSON.stringify(res.data ?? { ok: true }) };
      }

      if (name === 'browser_type') {
        const res = await this.hooks.execBrowserCommand({
          requestId,
          action: 'type',
          selector: String(args.selector ?? ''),
          text: String(args.text ?? ''),
          submit: Boolean(args.submit),
        });
        if (!res.ok) throw new Error(res.error || 'Browser type failed.');
        return { toolOutput: JSON.stringify(res.data ?? { ok: true }) };
      }

      if (name === 'browser_screenshot') {
        const res = await this.hooks.execBrowserCommand({ requestId, action: 'screenshot' });
        if (!res.ok) throw new Error(res.error || 'Browser screenshot failed.');
        const data = res.data as { dataUrl?: string; url?: string; title?: string } | undefined;
        return {
          toolOutput: JSON.stringify({
            ok: true,
            url: data?.url,
            title: data?.title,
            note: 'Screenshot captured and attached in chat.',
          }),
          screenshotDataUrl: data?.dataUrl,
        };
      }
    }

    // 4. Workspace file tools
    if (!projectPath) {
      throw new Error('No workspace folder is open. Select a project folder first.');
    }

    return executeFileTool(projectPath, name, args, conversationId, toolCallId);
  }
}

function summarizeTool(name: string, args: Record<string, unknown>): string {
  const p = typeof args.path === 'string' ? args.path : typeof args.subDir === 'string' ? args.subDir : '';
  switch (name) {
    case 'list_files':
      return `List files in ${p || '.'}`;
    case 'read_file':
      return `Read ${p}`;
    case 'search_text':
      return `Search "${String(args.query ?? '')}"`;
    case 'create_folder':
      return `Create folder ${p}`;
    case 'write_file':
      return `Write ${p}`;
    case 'edit_file':
      return `Edit ${p}`;
    case 'delete_file':
      return `Delete ${p}`;
    case 'run_command':
      return `Run: ${String(args.command ?? '').slice(0, 64)}`;
    case 'ssh_exec':
      return `SSH [${String(args.host ?? '')}]: ${String(args.command ?? '').slice(0, 52)}`;
    case 'browser_open':
      return `Open ${String(args.url ?? '')}`;
    case 'browser_read':
      return 'Read browser page';
    case 'browser_click':
      return `Click ${String(args.selector ?? '')}`;
    case 'browser_type':
      return `Type into ${String(args.selector ?? '')}`;
    case 'browser_screenshot':
      return 'Capture browser screenshot';
    default:
      return name;
  }
}

function buildToolPreview(
  projectPath: string,
  name: string,
  args: Record<string, unknown>
): { path: string; action: 'create' | 'edit' | 'delete' | 'mkdir'; diffText: string } {
  const p = String(args.path ?? '');
  if (name === 'write_file') {
    const pv = previewWriteFile(projectPath, p, String(args.content ?? ''));
    return { path: pv.relativePath, action: pv.action, diffText: pv.diffText };
  }
  if (name === 'edit_file') {
    const pv = previewEditFile(projectPath, p, String(args.target ?? ''), String(args.replacement ?? ''));
    return { path: pv.relativePath, action: 'edit', diffText: pv.diffText };
  }
  if (name === 'create_folder') {
    return { path: p, action: 'mkdir', diffText: `+ mkdir ${p}` };
  }
  if (name === 'delete_file') {
    return { path: p, action: 'delete', diffText: `- delete ${p}` };
  }
  return { path: p, action: 'edit', diffText: '' };
}

function executeFileTool(
  projectPath: string,
  name: string,
  args: Record<string, unknown>,
  conversationId: string,
  toolCallId: string
): { toolOutput: string; checkpoint?: FileDiffCheckpoint } {
  switch (name) {
    case 'list_files': {
      const tree = listWorkspaceTree(projectPath, String(args.subDir ?? '.'), 4, 200);
      return { toolOutput: JSON.stringify(tree) };
    }
    case 'read_file': {
      const res = readWorkspaceFile(
        projectPath,
        String(args.path ?? ''),
        typeof args.startLine === 'number' ? args.startLine : undefined,
        typeof args.endLine === 'number' ? args.endLine : undefined
      );
      return { toolOutput: JSON.stringify(res) };
    }
    case 'search_text': {
      const res = searchWorkspaceText(projectPath, String(args.query ?? ''));
      return { toolOutput: JSON.stringify(res) };
    }
    case 'create_folder': {
      const cp = applyCreateFolder(projectPath, String(args.path ?? ''), conversationId, toolCallId);
      return { toolOutput: JSON.stringify({ ok: true, path: cp.relativePath, action: 'mkdir' }), checkpoint: cp };
    }
    case 'write_file': {
      const cp = applyWriteFile(
        projectPath,
        String(args.path ?? ''),
        String(args.content ?? ''),
        conversationId,
        toolCallId
      );
      return {
        toolOutput: JSON.stringify({
          ok: true,
          path: cp.relativePath,
          action: cp.action,
          additions: cp.additions,
          deletions: cp.deletions,
        }),
        checkpoint: cp,
      };
    }
    case 'edit_file': {
      const cp = applyEditFile(
        projectPath,
        String(args.path ?? ''),
        String(args.target ?? ''),
        String(args.replacement ?? ''),
        conversationId,
        toolCallId
      );
      return {
        toolOutput: JSON.stringify({
          ok: true,
          path: cp.relativePath,
          action: cp.action,
          additions: cp.additions,
          deletions: cp.deletions,
        }),
        checkpoint: cp,
      };
    }
    case 'delete_file': {
      const cp = applyDeleteFile(projectPath, String(args.path ?? ''), conversationId, toolCallId);
      return { toolOutput: JSON.stringify({ ok: true, path: cp.relativePath, action: 'delete' }), checkpoint: cp };
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}
