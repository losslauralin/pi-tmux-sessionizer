#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const filePath = process.argv[2];
if (!filePath) {
  console.error("usage: node view-session.mjs <session.jsonl>");
  process.exit(2);
}

let last = "";
render();
setInterval(render, 1000).unref?.();
process.stdin.resume();

function render() {
  const entries = readEntries(filePath);
  const output = format(entries);
  if (output === last) return;
  last = output;
  process.stdout.write("\x1b[2J\x1b[H");
  process.stdout.write(output);
}

function readEntries(path) {
  try {
    return readFileSync(path, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return { type: "raw", raw: line };
        }
      });
  } catch (error) {
    return [{ type: "error", message: String(error) }];
  }
}

function format(entries) {
  const header = entries.find((entry) => entry.type === "session") ?? {};
  const lines = [];
  lines.push(`pi-subagents tmux view  ${basename(filePath)}`);
  lines.push(`file: ${filePath}`);
  if (header.id) lines.push(`session: ${header.id}`);
  if (header.parentSession) lines.push(`parent: ${header.parentSession}`);
  if (header.cwd) lines.push(`cwd: ${header.cwd}`);
  lines.push("".padEnd(80, "-"));

  for (const entry of entries) {
    if (entry.type === "session") continue;
    if (entry.type === "model_change") {
      lines.push(
        dim(
          `model: ${entry.provider ? `${entry.provider}/` : ""}${entry.modelId ?? "unknown"}`,
        ),
      );
      continue;
    }
    if (entry.type === "thinking_level_change") {
      lines.push(dim(`thinking: ${entry.thinkingLevel ?? "unknown"}`));
      continue;
    }
    if (entry.type === "message") {
      renderMessage(lines, entry.message);
      continue;
    }
    if (entry.type === "error") {
      lines.push(`error: ${entry.message}`);
    }
  }

  lines.push("".padEnd(80, "-"));
  lines.push(
    dim(
      "This is a viewer for an existing @gotgenes/pi-subagents session. It does not run or steer agents.",
    ),
  );
  lines.push(dim("Press Ctrl+B D to detach from tmux."));
  return `${lines.join("\n")}\n`;
}

function renderMessage(lines, message) {
  if (!message || typeof message !== "object") return;
  const role = message.role ?? "message";
  lines.push("");
  lines.push(bold(`${role}:`));
  for (const block of normalizeContent(message.content)) {
    if (block.type === "text") {
      lines.push(...wrap(String(block.text ?? "")));
    } else if (block.type === "toolCall") {
      lines.push(dim(`tool call: ${block.name ?? "unknown"}`));
      if (block.arguments)
        lines.push(...wrap(JSON.stringify(block.arguments, null, 2), "  "));
    } else if (block.type === "toolResult") {
      lines.push(dim(`tool result: ${block.toolName ?? "unknown"}`));
      lines.push(...wrap(extractText(block.content), "  "));
    }
  }
}

function normalizeContent(content) {
  if (typeof content === "string") return [{ type: "text", text: content }];
  return Array.isArray(content) ? content : [];
}

function extractText(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((block) => {
      if (typeof block === "string") return block;
      if (block?.type === "text") return block.text ?? "";
      return JSON.stringify(block);
    })
    .join("\n");
}

function wrap(text, prefix = "") {
  const width = Math.max(
    40,
    (process.stdout.columns || 100) - prefix.length - 2,
  );
  const out = [];
  for (const raw of text.split("\n")) {
    let line = raw;
    while (line.length > width) {
      out.push(prefix + line.slice(0, width));
      line = line.slice(width);
    }
    out.push(prefix + line);
  }
  return out;
}

function bold(text) {
  return `\x1b[1m${text}\x1b[22m`;
}

function dim(text) {
  return `\x1b[2m${text}\x1b[22m`;
}
