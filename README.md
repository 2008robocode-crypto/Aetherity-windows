# Aetherity

**A standalone, local-first agentic desktop IDE powered by `llama.cpp` (Vulkan).**  
No Ollama. No LM Studio. No cloud lock-in. Just a fast, minimal dark desktop app that works directly on your local files, folders, and projects.

---

## Why Aetherity?

Most local AI tools on Windows force you into either a cramped chat window where you can only attach files, or a raw terminal loop. **Aetherity** gives you a native, Antigravity-inspired windowed desktop experience where local models can actually inspect, search, create, edit, diff, and revert code inside your real project folders.

## Features (v1)

- **Standalone Local Engine** — Automatically downloads and manages `llama.cpp` (`llama-server.exe` with Vulkan acceleration) right inside Aetherity. Works smoothly on AMD, NVIDIA, and Intel GPUs without extra SDKs or background tray apps.
- **Built-in GGUF Model Manager** — Curated Hugging Face downloads with live progress, custom local `.gguf` import, context window control, and optional custom OpenAI-compatible API endpoints.
- **Fast & Thinking Dual Modes** — Switch directly in the composer between **Fast** (crisp, direct tool-calling edits with zero fluff, e.g. `Qwen3-Coder-30B-A3B-Instruct`) and **Thinking** (reasoning mode with collapsible `<think>` drawers, e.g. `Qwen3-30B-A3B` / `Qwen3-14B`).
- **Workspace & File Agent** — Open any local project folder, use `@file` / `@folder` mentions, run multi-step reads/searches/edits/folder creation, inspect unified diffs inline, and revert any change with one-click **Undo**.
- **Permissioned Safety (`Turbo` / `Ask`)** — Run autonomously inside your workspace in `Turbo` mode, or review approve/reject diff cards before any write/edit/delete in `Ask` mode.
- **Matte Obsidian Windowed UI** — Frameless native dark window, slim sidebar, floating composer, collapsible right pane (`Files`, `Changes`, `Engine`), and a clean Settings modal.

## Recommended Local Models

| Role | Model | Quant & Size | Notes |
| --- | --- | --- | --- |
| Fast coding (default) | `Qwen3-Coder-30B-A3B-Instruct` | `IQ4_XS` (~16.4 GB) / `Q4_K_M` (~18.6 GB) | MoE (3.3B active), direct non-thinking edits & strong tool calling |
| Thinking / hybrid | `Qwen3-30B-A3B` | `IQ4_XS` / `Q4_K_M` | Supports `enable_thinking` toggle for `<think>` reasoning |
| Compact companion (16 GB) | `Qwen2.5-Coder-14B-Instruct` / `Qwen3-14B` | `Q4_K_M` (~9 GB) | Fast daily driver for tighter VRAM budgets |

## Roadmap (v2+)

- [ ] Permissioned local PowerShell terminal & saved SSH hosts (with approval cards)
- [ ] Built-in Chromium Agentic Browser with allowed/denied URL rules
- [ ] Local voice dictation (Whisper)
- [ ] Scheduled automations & MCP / plugin support
- [ ] Packaged Windows `.exe` installer (GitHub Releases)

## Development

**Requirements:** Node.js 20+ (Windows 10/11 recommended for Vulkan `llama-server`).

```bash
git clone https://github.com/2008robocode-crypto/Aetherity-windows.git
cd Aetherity-windows
npm install
npm run dev
```

To build for production:

```bash
npm run build
```

To package standalone Windows `.exe` builds (installer + portable) into `release/`:

```bash
npm run dist:win
```

## Contributing

Contributions, issues, and feature ideas are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) to get started.

## License

MIT — see [LICENSE](LICENSE).
