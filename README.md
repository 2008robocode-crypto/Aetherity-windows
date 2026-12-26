# Aetherity

**A standalone, local-first agentic desktop IDE powered by `llama.cpp` (Vulkan).**  
No Ollama. No LM Studio. No cloud lock-in. Just a fast, minimal dark desktop app that works directly on your local files, folders, and projects.

---

## Why Aetherity?

Most local AI tools on Windows force you into either a cramped chat window where you can only attach files, or a raw terminal loop. **Aetherity** gives you a native, Antigravity-inspired windowed desktop experience where local models can actually inspect, search, create, edit, diff, and revert code inside your real project folders.

## Features (v1.1.0)

- **Standalone Local Engine** — Automatically downloads and manages `llama.cpp` (`llama-server.exe` with Vulkan acceleration) right inside Aetherity. Works smoothly on AMD, NVIDIA, and Intel GPUs without extra SDKs or background tray apps.
- **Built-in GGUF Model Manager** — Curated Hugging Face downloads with live progress, custom local `.gguf` import, context window control, and optional custom OpenAI-compatible API endpoints.
- **Fast & Thinking Dual Modes** — Switch directly in the composer between **Fast** (crisp, direct tool-calling edits with zero fluff, e.g. `Qwen3-Coder-30B-A3B-Instruct`) and **Thinking** (reasoning mode with collapsible `<think>` drawers, e.g. `Qwen3-30B-A3B` / `Qwen3-14B`).
- **Workspace & File Agent** — Open any local project folder, use `@file` / `@folder` mentions, run multi-step reads/searches/edits/folder creation, inspect unified diffs inline, and revert any change with one-click **Undo**.
- **Permissioned PowerShell & SSH Hosts** — Run local Windows PowerShell commands (`run_command`) and remote commands on saved SSH hosts (`ssh_exec`, native OpenSSH + `~/.ssh/config` import + `.pem` key picker) with separate local and remote **Ask / Turbo** approval cards.
- **Built-in Chromium Agentic Browser** — Live embedded Chromium **Web** tab (zero separate browser install!) with `browser_open` (`http/https` + local `file://` HTML), `browser_read` (numeric `ref` IDs), `browser_click` (smart ref/CSS/text fallback), `browser_type` (with `submit: true` / Enter), and `browser_screenshot` tools gated by editable **Allowed / Denied URL rules**.
- **Slash Commands & Smart Context** — `/` command palette (`/fix`, `/review`, `/explain`, `/test`, `/browse`, `/ssh`, `/fast`, `/think`, `/turbo`, `/ask`, `/new`, `/clear`), automatic context-window trimming, HTTP `Range` resumable GGUF downloads + custom Hugging Face URL pulls, editable `Files` pane (`Ctrl+S`, `+ File` / `+ Folder`, Git branch pill), and `Undo All`.
- **External API & Bearer Support** — Supports both `Standard (Base URL)` and `Bearer (Invoke URL)` endpoints with auto-sanitized API keys and `Test Connection`.
- **Auto-Detect In-Place Updater** — NSIS installer detects older Aetherity installs, closes running instances, updates cleanly in place, and keeps all downloaded models, engine, settings, and chats intact.
- **Liquid Glass Monochrome UI** — Frameless native dark glass window, slim sidebar, floating composer, 5-tab right pane (`Files`, `Diff`, `Term`, `Web`, `Engine`), and a frosted Settings modal.

## Recommended Local Models

| Role | Model | Quant & Size | Notes |
| --- | --- | --- | --- |
| Fast coding (default) | `Qwen3-Coder-30B-A3B-Instruct` | `IQ4_XS` (~16.4 GB) / `Q4_K_M` (~18.6 GB) | MoE (3.3B active), direct non-thinking edits & strong tool calling |
| Thinking / hybrid | `Qwen3-30B-A3B` | `IQ4_XS` / `Q4_K_M` | Supports `enable_thinking` toggle for `<think>` reasoning |
| Compact companion (16 GB) | `Qwen2.5-Coder-14B-Instruct` / `Qwen3-14B` | `Q4_K_M` (~9 GB) | Fast daily driver for tighter VRAM budgets |

## Installation & Usage

1. Download **[`Aetherity-Setup-1.1.0.exe`](https://github.com/2008robocode-crypto/Aetherity-windows/raw/main/Aetherity-Setup-1.1.0.exe)** (or grab it from the repository root).
2. Run **`Aetherity-Setup-1.1.0.exe`** to install (or seamlessly update an older install while preserving your models, engine, settings, and chats).
3. Inside Aetherity, click **Setup Local Engine → Install Vulkan Engine** (or **Settings → Models**), then download your preferred GGUF model (e.g. `Qwen3-Coder 30B A3B`).
4. Click **No Project** in the composer to open any local folder and start editing!

> **Requirements:** Windows 10/11 (64-bit). No Node.js, Ollama, or LM Studio required.

## Roadmap (v1.1+)

- [ ] Local voice dictation (Whisper)
- [ ] Full stdio MCP client runtime
- [ ] Auto-updater & signed GitHub Releases

## Contributing

Contributions, issues, and feature ideas are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) to get started.

## License

MIT — see [LICENSE](LICENSE).
