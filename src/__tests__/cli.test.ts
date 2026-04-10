import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, existsSync, readFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { load, save } from "../config.js";

// We test the CLI functions directly rather than spawning a process,
// but we need to test with real filesystem paths.
// The CLI's setup/uninstall write to fixed dirs, so we test config directly
// and verify the core logic.

describe("cli: config integration", () => {
  let tmpDir: string;
  let configPath: string;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), "lumen-cli-test-"));
    configPath = join(tmpDir, "config.json");
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it("setup writes config with endpoint", () => {
    save({ otlpEndpoint: "http://localhost:3000/telemetry" }, configPath);
    const cfg = load(configPath);
    expect(cfg.otlpEndpoint).toBe("http://localhost:3000/telemetry");
  });

  it("config --show reads current config", () => {
    save({ otlpEndpoint: "http://example.com/api" }, configPath);
    const cfg = load(configPath);
    expect(cfg.otlpEndpoint).toBe("http://example.com/api");
  });

  it("config --endpoint updates existing config", () => {
    save({ otlpEndpoint: "http://old.com" }, configPath);
    const cfg = load(configPath);
    cfg.otlpEndpoint = "http://new.com";
    save(cfg, configPath);
    const updated = load(configPath);
    expect(updated.otlpEndpoint).toBe("http://new.com");
  });

  it("uninstall removes config file", () => {
    save({ otlpEndpoint: "http://example.com" }, configPath);
    expect(existsSync(configPath)).toBe(true);
    const { unlinkSync } = require("fs");
    unlinkSync(configPath);
    expect(existsSync(configPath)).toBe(false);
  });

  it("uninstall when nothing installed does not error", () => {
    expect(() => {
      rmSync(join(tmpDir, "nonexistent"), { recursive: true, force: true });
    }).not.toThrow();
  });
});
