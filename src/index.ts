import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { isTmuxAvailable, TmuxManager } from "#src/tmux-manager";
import { createGetResultTool } from "#src/tools/get-result";
import { createSteerTool } from "#src/tools/steer";
import { createSubagentTool } from "#src/tools/subagent";
import { SubagentTracker } from "#src/tracker";

/**
 * Extract a stable parent session identifier from the extension context.
 * Falls back to a generated ID when the session context is unavailable.
 */
export function extractParentSessionInfo(pi: ExtensionAPI): {
  id: string;
  isReal: boolean;
} {
  try {
    const raw = pi as unknown as Record<string, unknown>;
    for (const candidate of [raw.session, raw.context]) {
      if (!candidate || typeof candidate !== "object") continue;
      const ctxObj = candidate as Record<string, unknown>;
      for (const value of [ctxObj.sessionId, ctxObj.id]) {
        if (typeof value === "string" && value.length > 0) {
          return { id: value, isReal: true };
        }
      }
    }
  } catch {
    // Ignore — warn below and fall back
  }

  const fallbackId = randomUUID().slice(0, 8);
  console.warn(
    `[pi-tmux-sessionizer] Could not extract parent session ID from ExtensionAPI. Falling back to generated ID ${fallbackId}.`,
  );
  return { id: fallbackId, isReal: false };
}

export default async function (pi: ExtensionAPI): Promise<void> {
  const configDir =
    process.env.PI_CODING_AGENT_DIR ?? join(homedir(), ".pi", "agent");

  // Initialize shared state
  const tracker = new SubagentTracker();
  const tmux = new TmuxManager();

  // Capture parent session identifier — real session ID if available, else generated
  const { id: parentSessionId, isReal: isRealSessionId } =
    extractParentSessionInfo(pi);

  // Pre-check tmux availability — warn early but don't abort (tools return
  // clear errors when tmux is missing, preserving graceful degradation).
  const tmuxReady = isTmuxAvailable();
  if (!tmuxReady) {
    console.warn(
      "[pi-tmux-sessionizer] tmux not found on PATH. Subagent tools will return clear errors. Install: apt install tmux or brew install tmux",
    );
  }

  pi.registerTool(createGetResultTool(tracker));
  pi.registerTool(createSteerTool(tracker, tmux));
  pi.registerTool(
    createSubagentTool(
      configDir,
      parentSessionId,
      tracker,
      tmux,
      undefined,
      isRealSessionId ? parentSessionId : undefined,
    ),
  );

  // Handle session shutdown: clean up tmux sessions and config dirs
  pi.on("session_shutdown", async () => {
    const sessionName = `_pi-sub-${parentSessionId}`;
    try {
      if (tmux.sessionExists(sessionName)) {
        tmux.destroySession(sessionName);
      }
    } catch (err) {
      console.error(
        `[pi-tmux-sessionizer] Failed to clean up tmux session: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    // Clean up config directories
    try {
      const { destroyParentConfigs } = await import("#src/subagent-config");
      destroyParentConfigs(parentSessionId);
    } catch {
      // Best-effort cleanup
    }

    tracker.clear();
  });
}
