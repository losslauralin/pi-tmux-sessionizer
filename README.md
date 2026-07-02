# pi-subagents-tmux-hook

A small Pi extension that opens existing `@gotgenes/pi-subagents` session transcripts in tmux.

This package does **not** spawn subagents, replace the `subagent` tool, steer agents, or implement a fallback runner. The source of truth remains `@gotgenes/pi-subagents`; this extension only gives its persisted session files a tmux workspace.

## Install

```bash
pi install git:github.com/losslauralin/pi-subagents-tmux-hook
```

During development:

```bash
pi install ./
pi -e ./
```

Pi loads `./src/index.ts` directly from the package manifest. There is no build or `dist/` step.

## Requirements

- `tmux`
- `pi`
- `@gotgenes/pi-subagents` installed and producing persisted subagent sessions

## Usage

Run normal subagents with the existing `subagent` tool. When you want a tmux view of their sessions, use:

```text
/subagents:tmux
```

The command lists discovered subagent sessions for the current parent session/project and opens the selected transcript in a tmux window. Use:

```text
/subagents:tmux all
```

to open all discovered sessions.

Attach from a shell with the session name shown in the notification, for example:

```bash
tmux attach -t _pi-subagents-<parentSessionId>
```

Each window runs a lightweight transcript viewer against the original JSONL session file. The viewer refreshes while the file changes and leaves the window under your control.

## Boundary

This extension intentionally avoids:

- registering `subagent`, `get_subagent_result`, or `steer_subagent`
- registering namespaced runner tools such as `tmux_subagent`
- monkey-patching `@gotgenes/pi-subagents`
- using PSD name collisions or private service replacement
- creating child Pi processes
- deleting tmux windows when subagent tasks finish

It is a tmux hook/viewer for subagent sessions, not a subagent backend.

## Development

```bash
pnpm install
pnpm run check
pnpm run lint
pnpm run test
```

## License

MIT
