import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  deriveTaskDir,
  discoverSubagentSessions,
} from "#src/session-discovery";

let tempDir = "";

afterEach(() => {
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  tempDir = "";
});

function makeTempDir(): string {
  tempDir = mkdtempSync(join(tmpdir(), "pi-subagents-tmux-hook-"));
  return tempDir;
}

describe("deriveTaskDir", () => {
  it("derives the @gotgenes/pi-subagents tasks directory", () => {
    expect(deriveTaskDir("/sessions/project/parent.jsonl")).toBe(
      "/sessions/project/parent/tasks",
    );
  });

  it("returns undefined without a parent session file", () => {
    expect(deriveTaskDir(undefined)).toBeUndefined();
  });
});

describe("discoverSubagentSessions", () => {
  it("reads child session metadata from the parent tasks directory", () => {
    const root = makeTempDir();
    const parent = join(root, "2026-07-02_parent.jsonl");
    const tasks = join(root, "2026-07-02_parent", "tasks");
    mkdirSync(tasks, { recursive: true });
    const child = join(tasks, "2026-07-02_child.jsonl");
    writeFileSync(
      child,
      [
        JSON.stringify({
          type: "session",
          version: 3,
          id: "child-session-id",
          timestamp: "2026-07-02T06:07:02.915Z",
          cwd: "/workspace/project",
          parentSession: "parent-session-id",
        }),
        JSON.stringify({
          type: "model_change",
          provider: "axonhub",
          modelId: "deepseek-v4-pro",
        }),
        JSON.stringify({
          type: "thinking_level_change",
          thinkingLevel: "high",
        }),
        JSON.stringify({
          type: "message",
          message: {
            role: "user",
            content: [
              { type: "text", text: "Explore the codebase and summarize it" },
            ],
          },
        }),
      ].join("\n"),
    );

    const sessions = discoverSubagentSessions({
      parentSessionFile: parent,
      cwd: "/workspace/project",
    });

    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      id: "child-session-id",
      filePath: child,
      parentSession: "parent-session-id",
      cwd: "/workspace/project",
      model: "deepseek-v4-pro",
      thinking: "high",
      description: "Explore the codebase and summarize it",
    });
  });

  it("discovers recent sessions from the project session root", () => {
    const root = makeTempDir();
    const project = join(root, "--workspace-project--");
    const tasks = join(project, "parent-session", "tasks");
    mkdirSync(tasks, { recursive: true });
    writeFileSync(
      join(tasks, "child.jsonl"),
      JSON.stringify({
        type: "session",
        version: 3,
        id: "child-id",
        timestamp: "2026-07-02T00:00:00.000Z",
      }),
    );

    const sessions = discoverSubagentSessions({
      cwd: "/workspace/project",
      sessionRoot: root,
    });

    expect(sessions.map((session) => session.id)).toEqual(["child-id"]);
  });
});
