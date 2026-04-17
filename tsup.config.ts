import { defineConfig } from "tsup";
import { cpSync } from "fs";

export default defineConfig({
  entry: ["src/plugin.ts", "src/cli.ts"],
  format: ["cjs"],
  platform: "node",
  noExternal: [/^(?!protobufjs).*/],
  external: ["@opencode-ai/plugin", "protobufjs"],
  splitting: false,
  dts: true,
  clean: true,
  sourcemap: true,
  esbuildOptions(options) {
    options.keepNames = true;
  },
  async onSuccess() {
    cpSync("src/copilot-hook.sh", "dist/copilot-hook.sh");
  },
});
