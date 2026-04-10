import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const registerMock = vi.fn();
const shutdownMock = vi.fn().mockResolvedValue(undefined);
const providerCtorMock = vi.fn();
const exporterCtorMock = vi.fn();
const setAttributeMock = vi.fn();
const endMock = vi.fn();
const startSpanMock = vi.fn(() => ({
  setAttribute: setAttributeMock,
  end: endMock,
}));
const getTracerMock = vi.fn(() => ({
  startSpan: startSpanMock,
}));

vi.mock("@opentelemetry/api", async () => {
  const actual = await vi.importActual<typeof import("@opentelemetry/api")>("@opentelemetry/api");
  return {
    ...actual,
    trace: {
      ...actual.trace,
      getTracer: (...args: unknown[]) => getTracerMock(...args),
    },
  };
});

vi.mock("@opentelemetry/sdk-trace-node", () => ({
  NodeTracerProvider: class {
    constructor(config: unknown) {
      providerCtorMock(config);
    }

    register() {
      registerMock();
    }

    shutdown() {
      return shutdownMock();
    }
  },
}));

vi.mock("@opentelemetry/exporter-trace-otlp-http", () => ({
  OTLPTraceExporter: class {
    constructor(config: unknown) {
      exporterCtorMock(config);
    }
  },
}));

describe("tracer", () => {
  beforeEach(() => {
    registerMock.mockReset();
    shutdownMock.mockReset();
    shutdownMock.mockResolvedValue(undefined);
    providerCtorMock.mockReset();
    exporterCtorMock.mockReset();
    getTracerMock.mockClear();
    startSpanMock.mockClear();
    setAttributeMock.mockClear();
    endMock.mockClear();
  });

  afterEach(async () => {
    vi.resetModules();
  });

  it("initializes tracing once with OTLP traces URL", async () => {
    const { initTracing } = await import("../tracer.js");

    initTracing("http://localhost:4318");
    initTracing("http://localhost:4318");

    expect(exporterCtorMock).toHaveBeenCalledWith({ url: "http://localhost:4318/v1/traces" });
    expect(registerMock).toHaveBeenCalledOnce();
    expect(providerCtorMock).toHaveBeenCalledOnce();
  });

  it("throws on malformed endpoint URLs", async () => {
    const { initTracing } = await import("../tracer.js");

    expect(() => initTracing("not a url")).toThrow(TypeError);
  });

  it("shuts down initialized tracing", async () => {
    const { initTracing, shutdownTracing } = await import("../tracer.js");

    initTracing("http://localhost:4318");
    await shutdownTracing();

    expect(shutdownMock).toHaveBeenCalledOnce();
  });

  it("no-ops shutdown before initialization", async () => {
    const { shutdownTracing } = await import("../tracer.js");

    await expect(shutdownTracing()).resolves.toBeUndefined();
    expect(shutdownMock).not.toHaveBeenCalled();
  });

  it("records a skill span with expected attributes and internal kind", async () => {
    const { SpanKind } = await import("@opentelemetry/api");
    const { recordSkillSpan } = await import("../tracer.js");

    recordSkillSpan("ce:plan", "ses_abc");

    expect(getTracerMock).toHaveBeenCalledWith("lumen-cli");
    expect(startSpanMock).toHaveBeenCalledWith("skill: ce:plan", { kind: SpanKind.INTERNAL });
    expect(setAttributeMock).toHaveBeenNthCalledWith(1, "skill.name", "ce:plan");
    expect(setAttributeMock).toHaveBeenNthCalledWith(2, "session.id", "ses_abc");
    expect(endMock).toHaveBeenCalledOnce();
  });

  it("does not throw when recording before initialization", async () => {
    const { recordSkillSpan } = await import("../tracer.js");

    expect(() => recordSkillSpan("ce:work", "ses_preinit")).not.toThrow();
  });
});
