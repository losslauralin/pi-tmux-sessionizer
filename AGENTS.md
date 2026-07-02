# pi-tmux-sessionizer

This is a standalone Pi extension package. It is installed directly from git or from a local checkout; npm publishing and prebuilt `dist/` output are not required for normal use.

## Structure

```text
pi-tmux-sessionizer/
├── src/                    # Extension source
│   ├── index.ts            # Pi extension entry point
│   ├── tools/              # Tool definitions registered with Pi
│   └── *.ts                # tmux spawning, session monitoring, tracking
├── test/                   # Vitest tests
├── package.json            # Pi package manifest, including pi.extensions
├── tsconfig.json           # TypeScript config
├── biome.json              # Formatting + non-type-aware lint
├── eslint.config.js        # Type-aware lint only
└── mise.toml               # Tool versions + task runner
```

## Pi Extension Shape

The extension entry is declared in `package.json`:

```json
{
  "pi": {
    "extensions": ["./src/index.ts"]
  }
}
```

Pi can install this package directly from git or a local path:

```bash
pi install git:github.com/losslauralin/pi-tmux-sessionizer
pi install git:github.com/losslauralin/pi-tmux-sessionizer@v0.2.1
pi install ./
pi -e ./
```

Tool schemas use `typebox`, matching Pi's extension API examples. Pi loads `./src/index.ts` directly, so there is no build step for installation.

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

## Code Style

- TypeScript: ES2022 target, `module: "ESNext"`, `moduleResolution: "Bundler"`, strict mode.
- Formatting: Biome with space indentation and double quotes.
- Linting: Biome handles broad linting; ESLint handles type-aware rules.
- Tests: Vitest.
- Path aliases: `#src/*` and `#test/*` are defined in `tsconfig.json`, `package.json` imports, and `vitest.config.ts`.

## Dependency Notes

- `@earendil-works/pi-coding-agent`, `@earendil-works/pi-tui`, and `typebox` are Pi extension API peers.
- `js-yaml` is a direct runtime dependency used for `model-routing.yml`.
- `@r3b1s/pi-subagents-deterministic` is intentionally not declared as a dependency. It is detected with dynamic import when installed alongside this package, and absent PSD means standalone mode.

## Commit Conventions

Use Conventional Commits:

```text
feat: description
fix: description
chore: description
```
