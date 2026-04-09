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
    expect(config).toEqual({ endpoint: undefined });
  });

  it("round-trips config through save and load", () => {
    save({ endpoint: "http://localhost:3000/telemetry" }, configPath);
    const config = load(configPath);
    expect(config.endpoint).toBe("http://localhost:3000/telemetry");
  });

  it("handles malformed JSON gracefully", () => {
    writeFileSync(configPath, "not json{{{");
    const config = load(configPath);
    expect(config).toEqual({ endpoint: undefined });
  });

  it("creates missing directory on save", () => {
    const nestedPath = join(tmpDir, "nested", "dir", "config.json");
    save({ endpoint: "http://example.com" }, nestedPath);
    const config = load(nestedPath);
    expect(config.endpoint).toBe("http://example.com");
  });
});
