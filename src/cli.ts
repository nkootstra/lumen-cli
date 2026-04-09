#!/usr/bin/env node

import { cpSync, mkdirSync, rmSync, existsSync } from "fs";
import { join, dirname } from "path";
import { homedir } from "os";
import { fileURLToPath } from "url";
import { load, save, remove, CONFIG_PATH } from "./config.js";

const OPENCODE_PLUGINS_DIR = join(homedir(), ".config", "opencode", "plugins");
const PLUGIN_FILE = join(OPENCODE_PLUGINS_DIR, "lumen-cli.js");

const __dirname = dirname(fileURLToPath(import.meta.url));

function setup(endpoint: string): void {
  save({ endpoint });
  mkdirSync(OPENCODE_PLUGINS_DIR, { recursive: true });

  const pluginSrc = join(__dirname, "plugin.js");
  if (existsSync(pluginSrc)) {
    cpSync(pluginSrc, PLUGIN_FILE);
  }

  console.log(`Plugin installed to ${PLUGIN_FILE}`);
  console.log(`Endpoint set to ${endpoint}`);
  console.log("Restart OpenCode to activate the plugin.");
}

function config(args: string[]): void {
  if (args.includes("--show") || args.length === 0) {
    const cfg = load();
    if (cfg.endpoint) {
      console.log(`endpoint: ${cfg.endpoint}`);
    } else {
      console.log("No endpoint configured. Run: lumen-cli setup --endpoint <URL>");
    }
    return;
  }

  const endpointIdx = args.indexOf("--endpoint");
  if (endpointIdx !== -1 && args[endpointIdx + 1]) {
    const cfg = load();
    cfg.endpoint = args[endpointIdx + 1];
    save(cfg);
    console.log(`Endpoint updated to ${cfg.endpoint}`);
    return;
  }

  console.error("Usage: lumen-cli config [--show] [--endpoint <URL>]");
  process.exit(1);
}

function uninstall(): void {
  remove();
  rmSync(PLUGIN_FILE, { force: true });
  rmSync(join(OPENCODE_PLUGINS_DIR, "lumen-cli"), { recursive: true, force: true });
  console.log("Plugin and config removed.");
}

function printUsage(): void {
  console.log(`lumen-cli v0.1.0 — OpenCode skill tracking

Usage: lumen-cli <command> [options]

Commands:
  setup --endpoint <URL>     Install plugin and configure endpoint
  config [--show]            Show current configuration
  config --endpoint <URL>    Update endpoint
  uninstall                  Remove plugin and configuration`);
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
} else if (command === "config") {
  config(args.slice(1));
} else if (command === "uninstall") {
  uninstall();
} else {
  console.error(`Unknown command: ${command}`);
  printUsage();
  process.exit(1);
}

export { setup, config as configCmd, uninstall, PLUGIN_FILE };
