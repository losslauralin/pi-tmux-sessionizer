import {
  existsSync,
  readdirSync,
  readFileSync,
  type Stats,
  statSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import type { SubagentSessionInfo } from "#src/types";

export const DEFAULT_LIMIT = 20;

interface HeaderEntry {
  type?: unknown;
  id?: unknown;
  timestamp?: unknown;
  cwd?: unknown;
  parentSession?: unknown;
}

interface DiscoveryOptions {
  parentSessionFile?: string;
  cwd: string;
  limit?: number;
  sessionRoot?: string;
}

/** Discover persisted @gotgenes/pi-subagents child session files. */
export function discoverSubagentSessions({
  parentSessionFile,
  cwd,
  limit = DEFAULT_LIMIT,
  sessionRoot,
}: DiscoveryOptions): SubagentSessionInfo[] {
  const roots = candidateTaskDirs(parentSessionFile, cwd, sessionRoot);
  const files = roots.flatMap((root) => listJsonlFiles(root));
  const deduped = [...new Set(files)];
  return deduped
    .map(readSessionInfo)
    .filter((info): info is SubagentSessionInfo => info !== undefined)
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, limit);
}

export function deriveTaskDir(
  parentSessionFile: string | undefined,
): string | undefined {
  if (!parentSessionFile) return undefined;
  return join(
    dirname(parentSessionFile),
    basename(parentSessionFile, ".jsonl"),
    "tasks",
  );
}

function candidateTaskDirs(
  parentSessionFile: string | undefined,
  cwd: string,
  sessionRoot: string | undefined,
): string[] {
  const dirs: string[] = [];
  const parentTaskDir = deriveTaskDir(parentSessionFile);
  if (parentTaskDir) dirs.push(parentTaskDir);

  const root =
    sessionRoot ??
    join(
      process.env.PI_CODING_AGENT_DIR ??
        join(process.env.HOME ?? "/tmp", ".pi", "agent"),
      "sessions",
    );
  const encoded = encodeCwd(cwd);
  const projectRoot = join(root, encoded);
  if (existsSync(projectRoot)) {
    for (const entry of safeReadDir(projectRoot)) {
      if (entry.endsWith(".jsonl")) continue;
      dirs.push(join(projectRoot, entry, "tasks"));
    }
  }

  return [...new Set(dirs)].filter((dir) => existsSync(dir));
}

function encodeCwd(cwd: string): string {
  return `--${cwd
    .replace(/[/\\]/g, "-")
    .replace(/^[A-Za-z]:-/, "")
    .replace(/^-+/, "")}--`;
}

function listJsonlFiles(root: string): string[] {
  if (!existsSync(root)) return [];
  const files: string[] = [];
  for (const name of safeReadDir(root)) {
    const path = join(root, name);
    let stat: Stats;
    try {
      stat = statSync(path);
    } catch {
      continue;
    }
    if (stat.isDirectory()) {
      files.push(...listJsonlFiles(path));
    } else if (stat.isFile() && name.endsWith(".jsonl")) {
      files.push(path);
    }
  }
  return files;
}

function readSessionInfo(filePath: string): SubagentSessionInfo | undefined {
  const lines = readFirstLines(filePath, 80);
  if (lines.length === 0) return undefined;

  const header = parseLine<HeaderEntry>(lines[0]);
  if (header?.type !== "session" || typeof header.id !== "string") {
    return undefined;
  }

  return {
    id: header.id,
    filePath,
    parentSession:
      typeof header.parentSession === "string"
        ? header.parentSession
        : undefined,
    cwd: typeof header.cwd === "string" ? header.cwd : undefined,
    startedAt: parseTimestamp(header.timestamp) ?? mtime(filePath),
    model: findModel(lines),
    thinking: findThinking(lines),
    description: findFirstUserText(lines) ?? header.id,
  };
}

function findModel(lines: string[]): string | undefined {
  for (const line of lines) {
    const entry = parseLine<Record<string, unknown>>(line);
    if (!entry) continue;
    if (entry.type === "model_change" && typeof entry.modelId === "string") {
      return entry.modelId;
    }
    const message = entry.message as Record<string, unknown> | undefined;
    if (message && typeof message.model === "string") return message.model;
  }
  return undefined;
}

function findThinking(lines: string[]): string | undefined {
  for (const line of lines) {
    const entry = parseLine<Record<string, unknown>>(line);
    if (
      entry?.type === "thinking_level_change" &&
      typeof entry.thinkingLevel === "string"
    ) {
      return entry.thinkingLevel;
    }
  }
  return undefined;
}

function findFirstUserText(lines: string[]): string | undefined {
  for (const line of lines) {
    const entry = parseLine<Record<string, unknown>>(line);
    const message = entry?.message as Record<string, unknown> | undefined;
    if (message?.role !== "user") continue;
    const text = extractContentText(message.content);
    if (text) return summarize(text);
  }
  return undefined;
}

function extractContentText(content: unknown): string | undefined {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return undefined;
  const parts = content
    .map((block) => {
      if (!block || typeof block !== "object") return "";
      const record = block as Record<string, unknown>;
      return record.type === "text" && typeof record.text === "string"
        ? record.text
        : "";
    })
    .filter(Boolean);
  return parts.join("\n") || undefined;
}

function summarize(text: string): string {
  const oneLine = text.replace(/\s+/g, " ").trim();
  return oneLine.length > 80 ? `${oneLine.slice(0, 77)}...` : oneLine;
}

function parseTimestamp(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function mtime(filePath: string): number {
  try {
    return statSync(filePath).mtimeMs;
  } catch {
    return 0;
  }
}

function readFirstLines(filePath: string, maxLines: number): string[] {
  try {
    return readFileSync(filePath, "utf8").split("\n").slice(0, maxLines);
  } catch {
    return [];
  }
}

function parseLine<T>(line: string): T | undefined {
  try {
    return JSON.parse(line) as T;
  } catch {
    return undefined;
  }
}

function safeReadDir(path: string): string[] {
  try {
    return readdirSync(path);
  } catch {
    return [];
  }
}
