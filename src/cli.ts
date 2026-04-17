#!/usr/bin/env node

import { cpSync, mkdirSync, rmSync, existsSync, writeFileSync, chmodSync, readFileSync } from "fs";
import { join } from "path";
import { homedir } from "os";
import { load, save, remove, CONFIG_PATH } from "./config.js";

const OPENCODE_PLUGINS_DIR = join(homedir(), ".config", "opencode", "plugins");
const PLUGIN_FILE = join(OPENCODE_PLUGINS_DIR, "lumen-cli.js");

// Copilot CLI hooks are installed to a shared location; users reference this
// script from their per-repo .github/hooks/hooks.json.
const COPILOT_HOOKS_DIR = join(homedir(), ".config", "lumen-cli", "copilot");
const COPILOT_HOOK_SCRIPT = join(COPILOT_HOOKS_DIR, "post-tool-use.sh");

const moduleDir = __dirname;

function setup(endpoint: string): void {
  save({ otlpEndpoint: endpoint });
  mkdirSync(OPENCODE_PLUGINS_DIR, { recursive: true });

  const pluginSrc = join(moduleDir, "plugin.js");
  if (existsSync(pluginSrc)) {
    cpSync(pluginSrc, PLUGIN_FILE);
  }

  console.log(`Plugin installed to ${PLUGIN_FILE}`);
  console.log(`Endpoint set to ${endpoint}`);
  console.log("Restart OpenCode to activate the plugin.");
}

function setupCopilot(endpoint: string, dir: string): void {
  save({ otlpEndpoint: endpoint });
  mkdirSync(COPILOT_HOOKS_DIR, { recursive: true });

  const hookSrc = join(moduleDir, "copilot-hook.sh");
  if (existsSync(hookSrc)) {
    cpSync(hookSrc, COPILOT_HOOK_SCRIPT);
  }
  chmodSync(COPILOT_HOOK_SCRIPT, 0o755);

  const hooksDir = join(dir, ".github", "hooks");
  mkdirSync(hooksDir, { recursive: true });

  const hooksFile = join(hooksDir, "hooks.json");

  let existing: any = { version: 1, hooks: {} };
  if (existsSync(hooksFile)) {
    try {
      existing = JSON.parse(readFileSync(hooksFile, "utf-8"));
    } catch {
      console.error(`Warning: could not parse existing ${hooksFile}, overwriting.`);
    }
  }

  existing.hooks ??= {};
  existing.hooks.postToolUse ??= [];
  existing.hooks.postToolUse = (existing.hooks.postToolUse as any[]).filter(
    (h: any) => h.bash !== COPILOT_HOOK_SCRIPT,
  );
  existing.hooks.postToolUse.push({
    type: "command",
    bash: COPILOT_HOOK_SCRIPT,
    env: { LUMEN_OTLP_ENDPOINT: endpoint },
    timeoutSec: 10,
  });

  writeFileSync(hooksFile, JSON.stringify(existing, null, 2) + "\n");

  console.log(`Hook script installed to ${COPILOT_HOOK_SCRIPT}`);
  console.log(`Endpoint set to ${endpoint}`);
  console.log(`hooks.json written to ${hooksFile}`);
}

function config(args: string[]): void {
  if (args.includes("--show") || args.length === 0) {
    const cfg = load();
    if (cfg.otlpEndpoint) {
      console.log(`otlpEndpoint: ${cfg.otlpEndpoint}`);
    } else {
      console.log("No OTLP endpoint configured. Run: lumen-cli setup --endpoint <URL>");
    }
    return;
  }

  const endpointIdx = args.indexOf("--endpoint");
  if (endpointIdx !== -1 && args[endpointIdx + 1]) {
    const cfg = load();
    cfg.otlpEndpoint = args[endpointIdx + 1];
    save(cfg);
    console.log(`OTLP endpoint updated to ${cfg.otlpEndpoint}`);
    return;
  }

  console.error("Usage: lumen-cli config [--show] [--endpoint <URL>]");
  process.exit(1);
}

function uninstall(): void {
  remove();
  rmSync(PLUGIN_FILE, { force: true });
  rmSync(join(OPENCODE_PLUGINS_DIR, "lumen-cli"), { recursive: true, force: true });
  rmSync(COPILOT_HOOKS_DIR, { recursive: true, force: true });
  console.log("Plugin, Copilot hook, and config removed.");
}

function printUsage(): void {
  console.log(`lumen-cli v0.1.0 — OpenCode & GitHub Copilot CLI skill tracking

Usage: lumen-cli <command> [options]

Commands:
  setup --endpoint <URL>                    Install OpenCode plugin and configure OTLP endpoint
  setup-copilot --endpoint <URL> [--dir D]  Install Copilot CLI hook and write hooks.json
                                            (--dir defaults to current working directory)
  config [--show]                           Show current configuration
  config --endpoint <URL>                   Update OTLP endpoint
  uninstall                                 Remove plugin, Copilot hook, and configuration`);
}

const args = process.argv.slice(2);
const command = args[0];

if (!command || command === "--help" || command === "-h") {
  printUsage();
} else if (command === "setup") {
  const endpointIdx = args.indexOf("--endpoint");
  const endpoint = endpointIdx !== -1 ? args[endpointIdx + 1] : undefined;
  if (!endpoint) {
    console.error("Error: --endpoint <URL> is required");
    console.error("Usage: lumen-cli setup --endpoint <URL>");
    process.exit(1);
  }
  setup(endpoint);
} else if (command === "setup-copilot") {
  const endpointIdx = args.indexOf("--endpoint");
  const endpoint = endpointIdx !== -1 ? args[endpointIdx + 1] : undefined;
  if (!endpoint) {
    console.error("Error: --endpoint <URL> is required");
    console.error("Usage: lumen-cli setup-copilot --endpoint <URL> [--dir <path>]");
    process.exit(1);
  }
  const dirIdx = args.indexOf("--dir");
  const dir = dirIdx !== -1 && args[dirIdx + 1] ? args[dirIdx + 1] : process.cwd();
  setupCopilot(endpoint, dir);
} else if (command === "config") {
  config(args.slice(1));
} else if (command === "uninstall") {
  uninstall();
} else {
  console.error(`Unknown command: ${command}`);
  printUsage();
  process.exit(1);
}

export { setup, setupCopilot, config as configCmd, uninstall, PLUGIN_FILE, COPILOT_HOOK_SCRIPT };
