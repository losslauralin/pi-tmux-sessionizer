import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

/**
 * Subagent config directory management.
 *
 * Each subagent gets an isolated config directory under
 * <PI_CODING_AGENT_DIR>/tmp/subagents/<parentSessionId>/<agentId>/
 *
 * Contains settings.json (model, thinking, tools), copied auth.json and
 * models.json from the parent config, and a sessions/ subdirectory.
 */

export interface SubagentConfigOptions {
  model?: string;
  thinking?: string;
  maxTurns?: number;
  tools?: string[];
}

/**
 * Create the config directory for a subagent.
 *
 * Returns the config directory path.
 */
export function createSubagentConfig(
  parentId: string,
  agentId: string,
  options: SubagentConfigOptions,
): { configDir: string; sessionDir: string } {
  const baseDir = getSubagentsBaseDir();
  const configDir = join(baseDir, parentId, agentId);
  const sessionDir = join(configDir, "sessions");

  // Create directories recursively
  mkdirSync(sessionDir, { recursive: true });

  // Start from the parent settings so provider/package extensions remain
  // available in the isolated subagent process, then apply per-agent overrides.
  const settings = buildSubagentSettings(options);
  if (options.model) settings.model = options.model;
  if (options.thinking) settings.thinking = options.thinking;
  if (options.maxTurns !== undefined) settings.maxTurns = options.maxTurns;
  if (options.tools) settings.tools = options.tools;

  writeFileSync(
    join(configDir, "settings.json"),
    JSON.stringify(settings, null, 2),
    "utf-8",
  );

  // Copy auth.json from parent config if it exists
  const parentConfigDir = getParentConfigDir();
  copyIfExists(
    join(parentConfigDir, "auth.json"),
    join(configDir, "auth.json"),
  );

  // Copy models.json from parent config if it exists
  copyIfExists(
    join(parentConfigDir, "models.json"),
    join(configDir, "models.json"),
  );

  return { configDir, sessionDir };
}

/**
 * Remove the config directory for a subagent.
 */
export function destroySubagentConfig(parentId: string, agentId: string): void {
  const baseDir = getSubagentsBaseDir();
  const configDir = join(baseDir, parentId, agentId);
  if (existsSync(configDir)) {
    rmSync(configDir, { recursive: true, force: true });
  }
}

/**
 * Remove the entire subagents directory for a parent session.
 */
export function destroyParentConfigs(parentId: string): void {
  const baseDir = getSubagentsBaseDir();
  const parentDir = join(baseDir, parentId);
  if (existsSync(parentDir)) {
    rmSync(parentDir, { recursive: true, force: true });
  }
}

/**
 * Get the base directory for subagent configs.
 */
function getSubagentsBaseDir(): string {
  const piDir = getParentConfigDir();
  return join(piDir, "tmp", "subagents");
}

/**
 * Get the parent pi config directory.
 */
function getParentConfigDir(): string {
  return (
    process.env.PI_CODING_AGENT_DIR ??
    join(process.env.HOME ?? "/tmp", ".pi", "agent")
  );
}

function buildSubagentSettings(
  options: SubagentConfigOptions,
): Record<string, unknown> {
  const settings = readParentSettings();
  const provider = getProviderName(options.model, settings.defaultProvider);
  if (provider) {
    settings.packages = filterProviderPackages(settings.packages, provider);
  } else {
    delete settings.packages;
  }
  return settings;
}

function readParentSettings(): Record<string, unknown> {
  try {
    const settingsPath = join(getParentConfigDir(), "settings.json");
    if (!existsSync(settingsPath)) return {};
    const parsed = JSON.parse(readFileSync(settingsPath, "utf-8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, unknown>;
  } catch {
    return {};
  }
}

function getProviderName(
  model: string | undefined,
  defaultProvider: unknown,
): string | undefined {
  const modelProvider = model?.includes("/")
    ? model.split("/", 1)[0]
    : undefined;
  if (modelProvider) return modelProvider;
  return typeof defaultProvider === "string" && defaultProvider.length > 0
    ? defaultProvider
    : undefined;
}

function filterProviderPackages(
  packages: unknown,
  provider: string,
): unknown[] | undefined {
  if (!Array.isArray(packages)) return undefined;

  const providerLower = provider.toLowerCase();
  const filtered = packages.filter((entry) => {
    const source = getPackageSource(entry)?.toLowerCase();
    return source?.includes(providerLower) ?? false;
  });

  return filtered.length > 0 ? filtered : undefined;
}

function getPackageSource(entry: unknown): string | undefined {
  if (typeof entry === "string") return entry;
  if (!entry || typeof entry !== "object") return undefined;
  const source = (entry as Record<string, unknown>).source;
  return typeof source === "string" ? source : undefined;
}

/**
 * Copy a file from source to destination if the source exists.
 */
function copyIfExists(src: string, dest: string): void {
  try {
    if (existsSync(src)) {
      copyFileSync(src, dest);
    }
  } catch {
    // Best-effort copy — log and continue
    console.warn(`[pi-tmux-sessionizer] Failed to copy ${src} to ${dest}`);
  }
}
