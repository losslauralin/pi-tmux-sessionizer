# pi-subagents-tmux-hook

This is a standalone Pi extension installed directly from git or a local checkout. Pi loads TypeScript source through `package.json` `pi.extensions`; there is no npm publish or `dist/` build path.

## Product Boundary

The extension is a viewer/hook for existing `@gotgenes/pi-subagents` sessions. It must not become a subagent runner.

Keep these boundaries intact:

- Do not register `subagent`, `get_subagent_result`, or `steer_subagent`.
- Do not register fallback runner tools such as `tmux_subagent`.
- Do not monkey-patch `@gotgenes/pi-subagents` or PSD internals.
- Do not spawn child `pi` agent processes.
- Do not own subagent lifecycle or auto-clean tmux windows when a task finishes.
- Read persisted subagent session files and open tmux views for them.

## Structure

```text
pi-subagents-tmux-hook/
├── src/index.ts              # Pi extension entry point, registers /subagents:tmux
├── src/session-discovery.ts  # Finds persisted subagent JSONL sessions
├── src/tmux-manager.ts       # Small safe wrapper around tmux CLI
├── src/view-session.mjs      # Transcript viewer run inside tmux windows
├── src/types.ts              # Shared types
└── test/                     # Vitest tests
```

## Commands

```bash
pnpm install
pnpm run check
pnpm run lint
pnpm run test
pnpm run format
pnpm run clean
```

`mise run ci` runs check, lint, and tests.

## Install

```bash
pi install git:github.com/losslauralin/pi-subagents-tmux-hook
pi install ./
pi -e ./
```

## Code Style

- TypeScript strict mode, ES2022 target, ESM modules.
- Formatting: Biome with spaces and double quotes.
- Linting: Biome plus type-aware ESLint.
- Tests: Vitest.
- Path aliases: `#src/*` and `#test/*`.

Use Conventional Commits: `feat:`, `fix:`, `chore:`.
