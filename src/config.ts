import { readFileSync, writeFileSync, mkdirSync, unlinkSync } from "fs";
import { dirname, join } from "path";
import { homedir } from "os";
import type { Config } from "./types.js";

const CONFIG_DIR = join(homedir(), ".config", "lumen-cli");
const CONFIG_PATH = join(CONFIG_DIR, "config.json");

export function load(path: string = CONFIG_PATH): Config {
  try {
    const content = readFileSync(path, "utf-8");
    const parsed = JSON.parse(content);
    return { otlpEndpoint: parsed.otlpEndpoint ?? undefined };
  } catch {
    return { otlpEndpoint: undefined };
  }
}

export function save(config: Config, path: string = CONFIG_PATH): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(config, null, 2) + "\n");
}

export function remove(path: string = CONFIG_PATH): void {
  try {
    unlinkSync(path);
  } catch {
    // ignore if doesn't exist
  }
}

export { CONFIG_DIR, CONFIG_PATH };
