import { defineConfig } from "tsup";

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
});
