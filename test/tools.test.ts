import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { textResult } from "#src/tools/helpers";

describe("textResult", () => {
  it("returns standard result format with text content", () => {
    const result = textResult("hello");
    expect(result.content).toEqual([{ type: "text", text: "hello" }]);
    expect(result.details).toEqual({});
  });

  it("includes details when provided", () => {
    const details = { foo: "bar" };
    const result = textResult("hello", details);
    expect(result.details).toBe(details);
  });
});

describe("Tool parameter schemas", () => {
  it("tmux_get_subagent_result has required agent_id", async () => {
    // We test the schema shape by importing the tool factory
    const { createGetResultTool } = await import("#src/tools/get-result");
    const { SubagentTracker } = await import("#src/tracker");
    const tracker = new SubagentTracker();
    const tool = createGetResultTool(tracker);
    const def = tool;
    expect(def.name).toBe("tmux_get_subagent_result");
    expect(def.description).toContain("non-blocking");
    // Verify parameter schema
    const schema = def.parameters as { properties?: Record<string, unknown> };
    expect(schema.properties?.agent_id).toBeDefined();
  });

  it("tmux_steer_subagent has agent_id, message, and kill parameters", async () => {
    const { createSteerTool } = await import("#src/tools/steer");
    const { TmuxManager } = await import("#src/tmux-manager");
    const { SubagentTracker } = await import("#src/tracker");
    const tracker = new SubagentTracker();
    const tmux = new TmuxManager();
    const tool = createSteerTool(tracker, tmux);
    expect(tool.name).toBe("tmux_steer_subagent");
    const schema = tool.parameters as { properties?: Record<string, unknown> };
    expect(schema.properties?.agent_id).toBeDefined();
    expect(schema.properties?.message).toBeDefined();
    expect(schema.properties?.kill).toBeDefined();
  });

  it("subagent tool has required parameters in standalone mode", async () => {
    // We test the schema exists without spawning a real tmux process.
    const { createSubagentTool } = await import("#src/tools/subagent");
    const { SubagentTracker } = await import("#src/tracker");
    const { TmuxManager } = await import("#src/tmux-manager");
    const tracker = new SubagentTracker();
    const tmux = new TmuxManager();
    const tool = createSubagentTool("/tmp/config", "parent-123", tracker, tmux);
    expect(tool.name).toBe("tmux_subagent");
    const schema = tool.parameters as { properties?: Record<string, unknown> };
    expect(schema.properties?.subagent_type).toBeDefined();
    expect(schema.properties?.prompt).toBeDefined();
    expect(schema.properties?.description).toBeDefined();
    expect(schema.properties?.model).toBeDefined();
    expect(schema.properties?.thinking).toBeDefined();
  });
});

describe("subagent tool signal wiring", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("passes combined signal to spawnSubagent when both parent and tool signals exist", async () => {
    const spawnSubagentMock = vi.fn().mockResolvedValue("agent-made-id");
    const isTmuxAvailableMock = vi.fn(() => true);

    vi.doMock("#src/spawner", () => ({
      spawnSubagent: spawnSubagentMock,
    }));
    vi.doMock("#src/tmux-manager", async () => {
      const actual =
        await vi.importActual<typeof import("#src/tmux-manager")>(
          "#src/tmux-manager",
        );
      return { ...actual, isTmuxAvailable: isTmuxAvailableMock };
    });

    // Must reset module registry so doMock takes effect
    vi.resetModules();

    const { createSubagentTool } = await import("#src/tools/subagent");
    const { SubagentTracker } = await import("#src/tracker");
    const { TmuxManager } = await import("#src/tmux-manager");

    const tracker = new SubagentTracker();
    const tmux = new TmuxManager();
    const parentSignal = new AbortController();

    const tool = createSubagentTool(
      "/tmp/config",
      "parent-123",
      tracker,
      tmux,
      parentSignal.signal,
    );

    const toolSignal = new AbortController();

    await tool.execute(
      "call-1",
      {
        subagent_type: "implementer",
        prompt: "test task",
        description: "test",
      },
      toolSignal.signal,
      undefined,
      {} as never,
    );

    expect(spawnSubagentMock).toHaveBeenCalledTimes(1);
    // The signal passed to spawnSubagent should be defined (combined signal)
    const signalArg = spawnSubagentMock.mock.calls[0][4];
    expect(signalArg).toBeDefined();
    expect(signalArg).not.toBe(parentSignal.signal);
    expect(signalArg).not.toBe(toolSignal.signal);
  });

  it("passes through when neither signal is provided", async () => {
    const spawnSubagentMock = vi.fn().mockResolvedValue("agent-made-id");
    const isTmuxAvailableMock = vi.fn(() => true);

    vi.doMock("#src/spawner", () => ({
      spawnSubagent: spawnSubagentMock,
    }));
    vi.doMock("#src/tmux-manager", async () => {
      const actual =
        await vi.importActual<typeof import("#src/tmux-manager")>(
          "#src/tmux-manager",
        );
      return { ...actual, isTmuxAvailable: isTmuxAvailableMock };
    });

    vi.resetModules();

    const { createSubagentTool } = await import("#src/tools/subagent");
    const { SubagentTracker } = await import("#src/tracker");
    const { TmuxManager } = await import("#src/tmux-manager");

    const tracker = new SubagentTracker();
    const tmux = new TmuxManager();

    const tool = createSubagentTool("/tmp/config", "parent-123", tracker, tmux);

    await tool.execute(
      "call-2",
      {
        subagent_type: "implementer",
        prompt: "test task",
        description: "test",
      },
      undefined,
      undefined,
      {} as never,
    );

    expect(spawnSubagentMock).toHaveBeenCalledTimes(1);
    const signalArg = spawnSubagentMock.mock.calls[0][4];
    expect(signalArg).toBeUndefined();
  });
});

describe("model routing in subagent tool", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uses explicit model from params when provided", async () => {
    const spawnSubagentMock = vi.fn().mockResolvedValue("agent-explicit");
    const isTmuxAvailableMock = vi.fn(() => true);

    vi.doMock("#src/spawner", () => ({
      spawnSubagent: spawnSubagentMock,
    }));
    vi.doMock("#src/tmux-manager", async () => {
      const actual =
        await vi.importActual<typeof import("#src/tmux-manager")>(
          "#src/tmux-manager",
        );
      return { ...actual, isTmuxAvailable: isTmuxAvailableMock };
    });

    vi.resetModules();

    const { createSubagentTool } = await import("#src/tools/subagent");
    const { SubagentTracker } = await import("#src/tracker");
    const { TmuxManager } = await import("#src/tmux-manager");

    const tracker = new SubagentTracker();
    const tmux = new TmuxManager();

    const tool = createSubagentTool("/tmp/config", "parent-123", tracker, tmux);

    await tool.execute(
      "call-3",
      {
        subagent_type: "implementer",
        prompt: "do the thing",
        description: "test explicit",
        model: "claude-sonnet-4-20250514",
        thinking: "high",
      },
      undefined,
      undefined,
      {} as never,
    );

    expect(spawnSubagentMock).toHaveBeenCalledTimes(1);
    // Check spawn params include the explicit model
    const spawnParams = spawnSubagentMock.mock.calls[0][0];
    expect(spawnParams.model).toBe("claude-sonnet-4-20250514");
    expect(spawnParams.thinking).toBe("high");
  });
});
