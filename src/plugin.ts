import type { Plugin } from "@opencode-ai/plugin";
import { load } from "./config.js";
import { initTracing, recordSkillSpan, shutdownTracing } from "./tracer.js";

let shutdownHandlersRegistered = false;

function registerShutdownHandlers(): void {
  if (shutdownHandlersRegistered) return;

  const shutdown = () => {
    shutdownTracing().finally(() => process.exit(0));
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  shutdownHandlersRegistered = true;
}

const LumenPlugin: Plugin = async () => {
  const config = load();
  const otlpEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT ?? config.otlpEndpoint;

  if (otlpEndpoint) {
    try {
      initTracing(otlpEndpoint);
    } catch {
      // Invalid endpoint values should fail closed so the plugin stays usable.
    }
  }

  registerShutdownHandlers();

  return {
    "tool.execute.after": async (
      input: { tool: string; sessionID: string; args?: any },
      output?: any,
    ) => {
      if (input.tool === "skill" && input.args?.name) {
        recordSkillSpan(input.args.name, input.sessionID);
      }
    },
  };
};

export default {
  id: "lumen-cli",
  server: LumenPlugin,
};
