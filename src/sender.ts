import { appendFileSync, mkdirSync } from "fs";
import { dirname, join } from "path";
import { homedir } from "os";
import type { SkillReport, Config } from "./types.js";

const FALLBACK_PATH = join(homedir(), ".local", "share", "lumen-cli", "fallback.jsonl");

export async function send(
  report: SkillReport,
  config: Config,
  fallbackPath: string = FALLBACK_PATH,
): Promise<void> {
  const body = JSON.stringify(report);

  if (config.endpoint) {
    try {
      const res = await fetch(config.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) return;
    } catch {
      // fall through to JSONL
    }
  }

  writeFallback(body, fallbackPath);
}

export function sendSync(
  report: SkillReport,
  fallbackPath: string = FALLBACK_PATH,
): void {
  writeFallback(JSON.stringify(report), fallbackPath);
}

function writeFallback(line: string, path: string): void {
  try {
    mkdirSync(dirname(path), { recursive: true });
    appendFileSync(path, line + "\n");
  } catch {
    // fire-and-forget — swallow all errors
  }
}

export { FALLBACK_PATH };
