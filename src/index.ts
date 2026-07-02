import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { discoverSubagentSessions } from "#src/session-discovery";
import {
  isInsideTmux,
  isTmuxAvailable,
  makeSessionName,
  makeWindowName,
  shellEscape,
  TmuxManager,
} from "#src/tmux-manager";
import type { SubagentSessionInfo } from "#src/types";

const VIEWER_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  "view-session.mjs",
);

interface OpenedWindow {
  session: SubagentSessionInfo;
  windowIndex: number;
  windowName: string;
}

interface CommandContext {
  cwd?: string;
  ui: {
    notify: (message: string, level: "info" | "warning" | "error") => void;
    select: (title: string, options: string[]) => Promise<string | undefined>;
  };
  sessionManager?: {
    getSessionFile?: () => string | undefined;
    getSessionId?: () => string | undefined;
  };
}

export default async function (pi: ExtensionAPI): Promise<void> {
  const tmux = new TmuxManager();

  pi.registerCommand("subagents:tmux", {
    description: "Open existing subagent session transcripts in tmux",
    handler: async (args: string, ctx: CommandContext) => {
      if (!isTmuxAvailable()) {
        ctx.ui.notify("tmux is not available on PATH.", "error");
        return;
      }

      const sessions = discoverSubagentSessions({
        parentSessionFile: getSessionFile(ctx),
      });

      if (sessions.length === 0) {
        ctx.ui.notify("No persisted subagent sessions found.", "info");
        return;
      }

      const selected = await selectSessions(args, sessions, ctx.ui);
      if (selected.length === 0) return;

      const sessionName = makeSessionName(getParentSessionId(ctx));
      const opened = selected.map((session): OpenedWindow => {
        const windowName = makeWindowName(session);
        const command = shellEscape([
          process.execPath,
          VIEWER_PATH,
          session.filePath,
        ]);
        const windowIndex = tmux.ensureWindow(sessionName, windowName, command);
        return { session, windowIndex, windowName };
      });

      if (isInsideTmux()) {
        const target = opened[0];
        ctx.ui.notify(formatSwitchMessage(sessionName, opened, target), "info");
        tmux.switchClient(sessionName, target.windowIndex);
        return;
      }

      ctx.ui.notify(formatAttachMessage(sessionName, opened), "info");
    },
  });
}

async function selectSessions(
  args: string,
  sessions: SubagentSessionInfo[],
  ui: {
    select: (title: string, options: string[]) => Promise<string | undefined>;
  },
): Promise<SubagentSessionInfo[]> {
  if (args.trim() === "all") return sessions;

  const labels = [
    ...(sessions.length > 1 ? ["Open all"] : []),
    ...sessions.map(labelSession),
  ];
  const choice = await ui.select("Subagent sessions for tmux", labels);
  if (!choice) return [];
  if (choice === "Open all") return sessions;
  const sessionLabelsOffset = sessions.length > 1 ? 1 : 0;
  const index = labels.indexOf(choice) - sessionLabelsOffset;
  return index >= 0 ? [sessions[index]] : [];
}

function formatAttachMessage(
  sessionName: string,
  opened: OpenedWindow[],
): string {
  return [
    `Opened ${opened.length} subagent session(s) in tmux: ${sessionName}`,
    formatWindows(opened),
    `Attach: tmux attach -t ${sessionName}`,
  ].join("\n");
}

function formatSwitchMessage(
  sessionName: string,
  opened: OpenedWindow[],
  target: OpenedWindow,
): string {
  return [
    `Opened ${opened.length} subagent session(s) in tmux: ${sessionName}`,
    formatWindows(opened),
    `Switching current tmux client to ${sessionName}:${target.windowIndex}`,
  ].join("\n");
}

function formatWindows(opened: OpenedWindow[]): string {
  return opened
    .map(
      (item) =>
        `- ${item.windowIndex}:${item.windowName} ${item.session.description}`,
    )
    .join("\n");
}

function labelSession(session: SubagentSessionInfo): string {
  const timestamp = new Date(session.startedAt).toLocaleString();
  const model = session.model ? ` · ${session.model}` : "";
  return `${session.description} · ${session.id.slice(0, 8)} · ${timestamp}${model}`;
}

function getSessionFile(ctx: CommandContext): string | undefined {
  const value = ctx?.sessionManager?.getSessionFile?.();
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function getParentSessionId(ctx: CommandContext): string {
  const fromManager = ctx?.sessionManager?.getSessionId?.();
  if (typeof fromManager === "string" && fromManager.length > 0) {
    return fromManager;
  }
  const sessionFile = getSessionFile(ctx);
  if (sessionFile)
    return (
      sessionFile
        .split(/[\\/]/)
        .pop()
        ?.replace(/\.jsonl$/, "") ?? "sessions"
    );
  return "sessions";
}
