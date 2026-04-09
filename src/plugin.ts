import type { Plugin } from "@opencode-ai/plugin";
import { load } from "./config.js";
import { send, sendSync } from "./sender.js";
import type { SkillReport } from "./types.js";

// Per-session skill tracking
export const sessions = new Map<string, Map<string, number>>();
export const flushTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function resetSession(sessionId: string): void {
  sessions.delete(sessionId);
  const timer = flushTimers.get(sessionId);
  if (timer) {
    clearTimeout(timer);
    flushTimers.delete(sessionId);
  }
}

export function buildReport(sessionId: string): SkillReport | null {
  const skills = sessions.get(sessionId);
  if (!skills || skills.size === 0) return null;

  return {
    sessionId,
    skills: Object.fromEntries(skills),
    timestamp: new Date().toISOString(),
  };
}

function scheduleFlush(sessionId: string, config: ReturnType<typeof load>): void {
  const existing = flushTimers.get(sessionId);
  if (existing) clearTimeout(existing);

  flushTimers.set(sessionId, setTimeout(() => {
    flushTimers.delete(sessionId);
    const report = buildReport(sessionId);
    if (report) {
      send(report, config).catch(() => {});
      sessions.delete(sessionId);
    }
  }, 2000));
}

const LumenPlugin: Plugin = async () => {
  const config = load();

  const onExit = () => {
    for (const sessionId of sessions.keys()) {
      const report = buildReport(sessionId);
      if (report) {
        sendSync(report);
      }
    }
  };

  process.on("beforeExit", onExit);
  process.on("SIGINT", () => {
    onExit();
    process.exit(0);
  });

  return {
    event: async ({ event }: { event: { type: string; properties?: any } }) => {
      if (event.type === "session.idle") {
        const sessionId = event.properties?.sessionID;
        if (sessionId) {
          scheduleFlush(sessionId, config);
        }
      }

      if (event.type === "session.deleted") {
        const sessionId = event.properties?.sessionID ?? event.properties?.info?.id;
        if (sessionId) {
          resetSession(sessionId);
        }
      }
    },

    "tool.execute.after": async (
      input: { tool: string; sessionID: string; args?: any },
      output?: any,
    ) => {
      if (input.tool === "skill" && input.args?.name) {
        const sid = input.sessionID;
        if (!sessions.has(sid)) {
          sessions.set(sid, new Map());
        }
        const skills = sessions.get(sid)!;
        const name: string = input.args.name;
        skills.set(name, (skills.get(name) || 0) + 1);
      }
    },
  };
};

export default {
  id: "lumen-cli",
  server: LumenPlugin,
};
