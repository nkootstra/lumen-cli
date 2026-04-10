import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { load, save } from "../config.js";

describe("config", () => {
  let tmpDir: string;
  let configPath: string;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), "lumen-cli-test-"));
    configPath = join(tmpDir, "config.json");
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  it("returns defaults when no config file exists", () => {
    const config = load(configPath);
    expect(config).toEqual({ otlpEndpoint: undefined });
  });

  it("round-trips config through save and load", () => {
    save({ otlpEndpoint: "http://localhost:3000/telemetry" }, configPath);
    const config = load(configPath);
    expect(config.otlpEndpoint).toBe("http://localhost:3000/telemetry");
  });

  it("handles malformed JSON gracefully", () => {
    writeFileSync(configPath, "not json{{{");
    const config = load(configPath);
    expect(config).toEqual({ otlpEndpoint: undefined });
  });

  it("ignores legacy endpoint key without migrating it", () => {
    writeFileSync(configPath, JSON.stringify({ endpoint: "http://legacy.example" }));
    const config = load(configPath) as Record<string, unknown>;
    expect(config).toEqual({ otlpEndpoint: undefined });
    expect(config.endpoint).toBeUndefined();
  });

  it("creates missing directory on save", () => {
    const nestedPath = join(tmpDir, "nested", "dir", "config.json");
    save({ otlpEndpoint: "http://example.com" }, nestedPath);
    const config = load(nestedPath);
    expect(config.otlpEndpoint).toBe("http://example.com");
  });
});
