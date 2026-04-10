import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const loadMock = vi.fn();
const initTracingMock = vi.fn();
const recordSkillSpanMock = vi.fn();
const shutdownTracingMock = vi.fn().mockResolvedValue(undefined);

vi.mock("../config.js", () => ({
  load: (...args: unknown[]) => loadMock(...args),
}));

vi.mock("../tracer.js", () => ({
  initTracing: (...args: unknown[]) => initTracingMock(...args),
  recordSkillSpan: (...args: unknown[]) => recordSkillSpanMock(...args),
  shutdownTracing: (...args: unknown[]) => shutdownTracingMock(...args),
}));

describe("plugin", () => {
  let originalSigint: NodeJS.SignalsListener[];
  let originalSigterm: NodeJS.SignalsListener[];
  let onSpy: ReturnType<typeof vi.spyOn>;
  let exitSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    vi.resetModules();
    loadMock.mockReset();
    initTracingMock.mockReset();
    recordSkillSpanMock.mockReset();
    shutdownTracingMock.mockReset();
    shutdownTracingMock.mockResolvedValue(undefined);
    delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;

    originalSigint = process.listeners("SIGINT");
    originalSigterm = process.listeners("SIGTERM");
    onSpy = vi.spyOn(process, "on");
    exitSpy = vi.spyOn(process, "exit").mockImplementation((() => undefined as never) as typeof process.exit);
  });

  afterEach(() => {
    onSpy.mockRestore();
    exitSpy.mockRestore();
    for (const listener of process.listeners("SIGINT")) {
      process.off("SIGINT", listener);
    }
    for (const listener of process.listeners("SIGTERM")) {
      process.off("SIGTERM", listener);
    }
    for (const listener of originalSigint) {
      process.on("SIGINT", listener);
    }
    for (const listener of originalSigterm) {
      process.on("SIGTERM", listener);
    }
  });

  async function buildHooks(config = { otlpEndpoint: undefined as string | undefined }) {
    loadMock.mockReturnValue(config);
    const pluginModule = await import("../plugin.js");
    return pluginModule.default.server({ directory: "/tmp/test" } as any);
  }

  it("records spans for skill invocations", async () => {
    const hooks = await buildHooks({ otlpEndpoint: "http://config-endpoint" });

    await hooks["tool.execute.after"]({ tool: "skill", sessionID: "sess_1", args: { name: "commit" } });

    expect(recordSkillSpanMock).toHaveBeenCalledWith("commit", "sess_1");
  });

  it("ignores non-skill tools", async () => {
    const hooks = await buildHooks();

    await hooks["tool.execute.after"]({ tool: "edit", sessionID: "sess_2", args: { filePath: "foo.ts" } });

    expect(recordSkillSpanMock).not.toHaveBeenCalled();
  });

  it("ignores skill invocations without a name", async () => {
    const hooks = await buildHooks();

    await hooks["tool.execute.after"]({ tool: "skill", sessionID: "sess_3", args: {} });
    await hooks["tool.execute.after"]({ tool: "skill", sessionID: "sess_3", args: { name: undefined } });

    expect(recordSkillSpanMock).not.toHaveBeenCalled();
  });

  it("initializes tracing from config when available", async () => {
    await buildHooks({ otlpEndpoint: "http://config-endpoint" });

    expect(initTracingMock).toHaveBeenCalledWith("http://config-endpoint");
  });

  it("fails closed when endpoint is malformed", async () => {
    initTracingMock.mockImplementation(() => {
      throw new TypeError("Invalid URL");
    });

    await expect(buildHooks({ otlpEndpoint: "not a url" })).resolves.toBeDefined();
    expect(initTracingMock).toHaveBeenCalledWith("not a url");
  });

  it("prefers env var endpoint over config", async () => {
    process.env.OTEL_EXPORTER_OTLP_ENDPOINT = "http://env-endpoint";

    await buildHooks({ otlpEndpoint: "http://config-endpoint" });

    expect(initTracingMock).toHaveBeenCalledWith("http://env-endpoint");
  });

  it("initializes tracing from env var when config is empty", async () => {
    process.env.OTEL_EXPORTER_OTLP_ENDPOINT = "http://env-only";

    await buildHooks();

    expect(initTracingMock).toHaveBeenCalledWith("http://env-only");
  });

  it("does not initialize tracing when no endpoint is configured", async () => {
    await buildHooks();

    expect(initTracingMock).not.toHaveBeenCalled();
  });

  it("registers SIGINT and SIGTERM shutdown handlers", async () => {
    await buildHooks();

    expect(onSpy).toHaveBeenCalledWith("SIGINT", expect.any(Function));
    expect(onSpy).toHaveBeenCalledWith("SIGTERM", expect.any(Function));
  });

  it("does not register duplicate shutdown handlers across repeated bootstrap", async () => {
    await buildHooks();
    onSpy.mockClear();

    await buildHooks();

    expect(onSpy).not.toHaveBeenCalledWith("SIGINT", expect.any(Function));
    expect(onSpy).not.toHaveBeenCalledWith("SIGTERM", expect.any(Function));
  });

  it("shuts down tracing and exits on SIGINT", async () => {
    await buildHooks();

    const handler = onSpy.mock.calls.find(([event]) => event === "SIGINT")?.[1] as (() => void) | undefined;
    expect(handler).toBeTypeOf("function");

    handler?.();
    await Promise.resolve();
    await Promise.resolve();

    expect(shutdownTracingMock).toHaveBeenCalledOnce();
    expect(exitSpy).toHaveBeenCalledWith(0);
  });
});
