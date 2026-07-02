/** Shared types for pi-subagents-tmux-hook. */

/** A subagent session file created by @gotgenes/pi-subagents. */
export interface SubagentSessionInfo {
  /** Pi session id read from the JSONL session header. */
  id: string;
  /** Absolute path to the child session JSONL file. */
  filePath: string;
  /** Parent Pi session id or file path recorded by the child session. */
  parentSession?: string;
  /** Working directory recorded in the child session header. */
  cwd?: string;
  /** Header timestamp as epoch milliseconds. */
  startedAt: number;
  /** Best-effort model id from the child transcript. */
  model?: string;
  /** Best-effort thinking level from the child transcript. */
  thinking?: string;
  /** First user prompt text, used as a human label. */
  description: string;
}

/** Options passed to tmux manager commands. */
export interface TmuxOptions {
  /** Timeout in milliseconds for tmux CLI calls. Default: 5000. */
  timeout?: number;
}
