import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdtempSync, rmSync, readFileSync, existsSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { send, sendSync } from "../sender.js";
import type { SkillReport } from "../types.js";

const report: SkillReport = {
  sessionId: "sess_123",
  skills: { commit: 2, "review-pr": 1 },
  timestamp: "2026-04-09T14:00:00Z",
};

describe("sender", () => {
  let tmpDir: string;
  let fallbackPath: string;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), "lumen-sender-test-"));
    fallbackPath = join(tmpDir, "fallback.jsonl");
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it("POSTs to endpoint on success", async () => {
    const mockFetch = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", mockFetch);

    await send(report, { endpoint: "http://localhost:3000/telemetry" }, fallbackPath);

    expect(mockFetch).toHaveBeenCalledOnce();
    const [url, opts] = mockFetch.mock.calls[0];
    expect(url).toBe("http://localhost:3000/telemetry");
    expect(opts.method).toBe("POST");
    expect(JSON.parse(opts.body)).toEqual(report);
    expect(existsSync(fallbackPath)).toBe(false);
  });

  it("writes to JSONL when no endpoint configured", async () => {
    await send(report, { endpoint: undefined }, fallbackPath);

    const content = readFileSync(fallbackPath, "utf-8").trim();
    expect(JSON.parse(content)).toEqual(report);
  });

  it("falls back to JSONL on network failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network error")));

    await send(report, { endpoint: "http://localhost:9999" }, fallbackPath);

    const content = readFileSync(fallbackPath, "utf-8").trim();
    expect(JSON.parse(content)).toEqual(report);
  });

  it("falls back to JSONL on non-2xx response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));

    await send(report, { endpoint: "http://localhost:3000" }, fallbackPath);

    const content = readFileSync(fallbackPath, "utf-8").trim();
    expect(JSON.parse(content)).toEqual(report);
  });

  it("does not throw when both endpoint and JSONL fail", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("fail")));
    // Use a path that can't be written (directory doesn't exist and path is invalid)
    const badPath = "/dev/null/impossible/path/fallback.jsonl";

    await expect(send(report, { endpoint: "http://fail" }, badPath)).resolves.toBeUndefined();
  });

  it("creates fallback directory on first write", async () => {
    const nestedPath = join(tmpDir, "nested", "dir", "fallback.jsonl");

    await send(report, { endpoint: undefined }, nestedPath);

    expect(existsSync(nestedPath)).toBe(true);
  });

  it("sendSync writes to JSONL", () => {
    sendSync(report, fallbackPath);

    const content = readFileSync(fallbackPath, "utf-8").trim();
    expect(JSON.parse(content)).toEqual(report);
  });
});
