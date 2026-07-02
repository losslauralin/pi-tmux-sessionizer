# pi-tmux-sessionizer (PTS)

Spawn subagents as real `pi` processes in detached tmux windows, with full TUI observability, external control, and session file result extraction.

This repo is a standalone Pi package. It is meant to be installed directly from git or from a local checkout; publishing to npm and prebuilding a `dist/` bundle are not required.

## Install

Install globally from git:

```bash
pi install git:github.com/losslauralin/pi-tmux-sessionizer
```

Pin a tag or commit when you want reproducible installs:

```bash
pi install git:github.com/losslauralin/pi-tmux-sessionizer@v0.2.1
```

Install project-locally into `.pi/settings.json`:

```bash
pi install -l git:github.com/losslauralin/pi-tmux-sessionizer
```

During development, install or try the local checkout:

```bash
pi install ./
pi -e ./
```

The package manifest loads the extension from `./src/index.ts`, so Pi runs the TypeScript source directly.

## Requirements

- `tmux` must be installed on your system:
  - macOS: `brew install tmux`
  - Ubuntu/Debian: `apt install tmux`
  - Fedora: `dnf install tmux`
- `pi` CLI

## Features

- Full TUI visibility: each subagent runs in its own tmux window with the complete pi TUI, tool calls, thinking indicators, and model responses visible in real time.
- One session per parent: all subagents for a parent pi session are grouped in a single tmux session (`_pi-sub-<id>`) with one window per subagent.
- Standard tmux navigation: `C-b n`/`p`/`0-9` to switch between subagent windows, `C-b d` to detach.
- External control: steer subagents by typing directly in their tmux window, or use the `steer_subagent` tool.
- Result extraction: completion is detected by monitoring the subagent's JSONL session file; results are extracted from the last assistant message.
- No tmux dependency on parent: your main pi session runs normally; tmux is only needed for subagent spawning.

## Usage

Once installed, the extension registers:

- `subagent`: spawn a subagent in a tmux window. In standalone mode this package owns the tool; when `pi-subagents-deterministic` is installed, PSD's `subagent` tool routes through PTS's tmux spawner.
- `get_subagent_result`: retrieve a subagent's result.
- `steer_subagent`: send a message or Ctrl+C to a subagent.

### Attaching to the tmux session

To watch subagent execution in real time:

```bash
tmux attach -t _pi-sub-<parentSessionId>
```

Replace `<parentSessionId>` with the session ID shown in the tool output. Use `tmux list-sessions` to find active sessions.

### Steer by typing

While attached to the tmux session, you can type directly into any subagent's window. It is received as user input by the pi process.

### Kill subagents

- From tmux: press `Ctrl+C` in the subagent's window.
- From the `steer_subagent` tool: set `kill: true`.

## Composition with pi-subagents-deterministic (PSD)

Install both packages for the best experience:

```bash
pi install npm:@gotgenes/pi-subagents
pi install git:github.com/r3b1s/pi-subagents-deterministic
pi install git:github.com/losslauralin/pi-tmux-sessionizer
```

Load order: `@gotgenes/pi-subagents` before PSD before PTS. Pi loads extensions alphabetically by package name, so this happens automatically.

When both PSD and PTS are installed:

- PSD handles model routing from `model-routing.yml`: deterministic model selection with fallback.
- PTS handles tmux spawning: each subagent runs in its own tmux window for full observability.
- PSD's `subagent` tool wins the name collision and routes through PTS's spawner.

## Development

```bash
pnpm install
pnpm run check
pnpm run lint
pnpm run test
```

## How it works

1. On the first subagent spawn, PTS creates a detached tmux session named `_pi-sub-<parentSessionId>`.
2. Each subagent gets its own tmux window with a `pi --session-id <id> "<prompt>"` command.
3. A config directory is created at `$PI_CODING_AGENT_DIR/tmp/subagents/<parentId>/<agentId>/` with isolated settings, auth, and models.
4. The session JSONL file is monitored for completion: user message, assistant text, then 3s inactivity.
5. On parent session shutdown, the tmux session and config directories are cleaned up.

## License

MIT
