import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/plugin.ts", "src/cli.ts"],
  format: ["esm"],
  noExternal: [/.*/],
  external: ["@opencode-ai/plugin"],
  splitting: false,
  dts: true,
  clean: true,
  sourcemap: true,
});
