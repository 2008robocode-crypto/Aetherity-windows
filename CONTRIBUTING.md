# Contributing to Aetherity

Thanks for checking out **Aetherity**! Whether you're fixing a UI quirk, tuning `llama.cpp` Vulkan flags, or building new agent tools, contributions are welcome.

## Getting Started

1. Fork the repository and clone your fork.
2. Install dependencies: `npm install`
3. Start the desktop app in dev mode: `npm run dev`
4. Verify types and builds before opening a PR: `npm run typecheck && npm run build`

## Guidelines

- Keep `electron/` (main process, engine, filesystem agent) strictly typed and isolated behind `electron/preload.ts`.
- Never commit `.gguf` weights, `llama-server.exe`, or local `user-data/` files.
- Prefer small, focused pull requests with a short note on what changed and how you tested it.
