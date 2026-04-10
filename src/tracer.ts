import { trace, SpanKind } from "@opentelemetry/api";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";
import { SimpleSpanProcessor } from "@opentelemetry/sdk-trace-base";
import { ATTR_SERVICE_NAME } from "@opentelemetry/semantic-conventions";

const TRACER_NAME = "lumen-cli";

let provider: NodeTracerProvider | null = null;

function buildTraceUrl(otlpEndpoint: string): string {
  return new URL("v1/traces", otlpEndpoint.endsWith("/") ? otlpEndpoint : `${otlpEndpoint}/`).toString();
}

export function initTracing(otlpEndpoint: string): void {
  if (provider) return;

  const traceUrl = buildTraceUrl(otlpEndpoint);
  const exporter = new OTLPTraceExporter({
    url: traceUrl,
  });

  provider = new NodeTracerProvider({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: TRACER_NAME,
    }),
    spanProcessors: [new SimpleSpanProcessor(exporter)],
  });
  provider.register();
}

export async function shutdownTracing(): Promise<void> {
  if (!provider) return;

  const currentProvider = provider;
  provider = null;
  await currentProvider.shutdown();
}

export function recordSkillSpan(skillName: string, sessionId: string): void {
  const tracer = trace.getTracer(TRACER_NAME);
  const span = tracer.startSpan(`skill: ${skillName}`, { kind: SpanKind.INTERNAL });
  span.setAttribute("skill.name", skillName);
  span.setAttribute("session.id", sessionId);
  span.end();
}
