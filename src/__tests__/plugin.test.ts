import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import pluginModule, { sessions, flushTimers, resetSession, buildReport } from "../plugin.js";

const LumenPlugin = pluginModule.server;

// Mock config to avoid touching real filesystem
vi.mock("../config.js", () => ({
  load: () => ({ endpoint: undefined }),
}));

// Mock sender to capture calls
const sendMock = vi.fn().mockResolvedValue(undefined);
const sendSyncMock = vi.fn();
vi.mock("../sender.js", () => ({
  send: (...args: any[]) => sendMock(...args),
  sendSync: (...args: any[]) => sendSyncMock(...args),
}));

describe("plugin", () => {
  let hooks: any;

  beforeEach(async () => {
    sessions.clear();
    for (const [id, timer] of flushTimers) {
      clearTimeout(timer);
    }
    flushTimers.clear();
    sendMock.mockClear();
    sendSyncMock.mockClear();
    vi.useFakeTimers();
    hooks = await LumenPlugin({ directory: "/tmp/test" } as any);
  });

  afterEach(() => {
    vi.useRealTimers();
    sessions.clear();
    flushTimers.clear();
  });

  it("tracks skills through a full session lifecycle", async () => {
    // Skills invoked
    await hooks["tool.execute.after"]({ tool: "skill", sessionID: "sess_1", args: { name: "commit" } });
    await hooks["tool.execute.after"]({ tool: "skill", sessionID: "sess_1", args: { name: "review-pr" } });
    await hooks["tool.execute.after"]({ tool: "skill", sessionID: "sess_1", args: { name: "commit" } });

    expect(sessions.get("sess_1")?.get("commit")).toBe(2);
    expect(sessions.get("sess_1")?.get("review-pr")).toBe(1);

    // Session idle triggers flush
    await hooks.event({ event: { type: "session.idle", properties: { sessionID: "sess_1" } } });
    vi.advanceTimersByTime(2000);

    expect(sendMock).toHaveBeenCalledOnce();
    const report = sendMock.mock.calls[0][0];
    expect(report.sessionId).toBe("sess_1");
    expect(report.skills).toEqual({ commit: 2, "review-pr": 1 });
  });

  it("counts same skill multiple times", async () => {
    for (let i = 0; i < 5; i++) {
      await hooks["tool.execute.after"]({ tool: "skill", sessionID: "sess_2", args: { name: "commit" } });
    }

    expect(sessions.get("sess_2")?.get("commit")).toBe(5);
  });

  it("tracks different skills independently", async () => {
    await hooks["tool.execute.after"]({ tool: "skill", sessionID: "sess_3", args: { name: "commit" } });
    await hooks["tool.execute.after"]({ tool: "skill", sessionID: "sess_3", args: { name: "test" } });
    await hooks["tool.execute.after"]({ tool: "skill", sessionID: "sess_3", args: { name: "deploy" } });

    const skills = sessions.get("sess_3")!;
    expect(skills.size).toBe(3);
    expect(skills.get("commit")).toBe(1);
    expect(skills.get("test")).toBe(1);
    expect(skills.get("deploy")).toBe(1);
  });

  it("does not send report when no skills were invoked", async () => {
    // Idle with no skills tracked for this session
    await hooks.event({ event: { type: "session.idle", properties: { sessionID: "sess_4" } } });
    vi.advanceTimersByTime(2000);

    expect(sendMock).not.toHaveBeenCalled();
  });

  it("clears state on session.deleted", async () => {
    await hooks["tool.execute.after"]({ tool: "skill", sessionID: "sess_5", args: { name: "commit" } });

    await hooks.event({ event: { type: "session.deleted", properties: { sessionID: "sess_5" } } });

    expect(sessions.has("sess_5")).toBe(false);
  });

  it("ignores non-skill tools", async () => {
    await hooks["tool.execute.after"]({ tool: "edit", sessionID: "sess_6", args: { filePath: "foo.ts" } });
    await hooks["tool.execute.after"]({ tool: "bash", sessionID: "sess_6", args: { command: "ls" } });
    await hooks["tool.execute.after"]({ tool: "read", sessionID: "sess_6", args: {} });

    expect(sessions.has("sess_6")).toBe(false);
  });

  it("ignores skill invocation with no name", async () => {
    await hooks["tool.execute.after"]({ tool: "skill", sessionID: "sess_7", args: {} });
    await hooks["tool.execute.after"]({ tool: "skill", sessionID: "sess_7", args: { name: undefined } });

    expect(sessions.has("sess_7")).toBe(false);
  });

  it("buildReport returns null for unknown session", () => {
    expect(buildReport("nonexistent")).toBeNull();
  });

  it("buildReport returns null when no skills tracked", () => {
    sessions.set("sess_8", new Map());
    expect(buildReport("sess_8")).toBeNull();
  });

  it("tracks multiple sessions independently", async () => {
    await hooks["tool.execute.after"]({ tool: "skill", sessionID: "sess_a", args: { name: "commit" } });
    await hooks["tool.execute.after"]({ tool: "skill", sessionID: "sess_b", args: { name: "deploy" } });

    // New session.created for sess_b should NOT wipe sess_a
    expect(sessions.get("sess_a")?.get("commit")).toBe(1);
    expect(sessions.get("sess_b")?.get("deploy")).toBe(1);

    // Idle for sess_a only flushes sess_a
    await hooks.event({ event: { type: "session.idle", properties: { sessionID: "sess_a" } } });
    vi.advanceTimersByTime(2000);

    expect(sendMock).toHaveBeenCalledOnce();
    expect(sendMock.mock.calls[0][0].sessionId).toBe("sess_a");
    expect(sessions.has("sess_a")).toBe(false);
    expect(sessions.get("sess_b")?.get("deploy")).toBe(1);
  });
});
