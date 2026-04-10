# OTEL Tracing Support for lumen-cli

**Date:** April 2026  
**Status:** Draft  
**Scope:** Standard

---

## Problem Statement

The lumen-cli plugin currently tracks skill invocations and delivers them via a bespoke HTTP POST to a configurable endpoint, with a JSONL file fallback. This approach is non-standard, not integrated with existing observability infrastructure, and produces coarse session-level summaries rather than individual event data.

The goal is to replace this custom delivery pipeline with OpenTelemetry traces, enabling skill invocation data to flow into an existing Grafana stack alongside other observability signals.

---

## Goals

- Emit an OTEL trace span for each skill invocation captured by the plugin
- Replace the existing bespoke HTTP POST sender and JSONL fallback with an OTLP exporter
- Integrate cleanly with a Grafana/Tempo stack via standard OTLP protocol
- Keep the plugin self-contained (bundle OTEL SDK into `dist/plugin.js`)

## Non-Goals

- Emitting OTEL metrics or logs (traces only for this iteration)
- Session-level span hierarchy (each skill span is a root span or minimal parent)
- Tracking non-skill tool calls (e.g., `edit`, `read`, `bash`)
- Keeping the legacy HTTP POST or JSONL fallback paths

---

## User-Facing Behavior

### Configuration

The existing `endpoint` config field is renamed to `otlpEndpoint`. It points at an OTLP/HTTP receiver (e.g., `http://localhost:4318`). The `lumen-cli config --endpoint <URL>` command is updated accordingly.

The `OTEL_EXPORTER_OTLP_ENDPOINT` environment variable, when set, overrides the config file value. Only OTLP/HTTP is supported (no gRPC); the protocol is fixed to avoid native binding issues when bundling with tsup.

If no endpoint is configured and no env var is set, the plugin emits no spans. No error is shown to the user.

### Trace Structure

Each skill invocation produces one OTLP trace span with the following attributes:

| Attribute | Value |
|---|---|
| `span.name` | `skill: <name>` (e.g., `skill: ce:plan`) |
| `service.name` | `lumen-cli` |
| `session.id` | OpenCode session ID |
| `skill.name` | Skill name (e.g., `ce:plan`) |
| `span.kind` | `INTERNAL` |

Spans are emitted when the skill invocation is recorded (i.e., on `tool.execute.after` for `skill` tool calls), not deferred to session flush. This gives near-real-time data rather than end-of-session batches.

The span start time should reflect when the skill was invoked. Since `tool.execute.after` fires post-execution, the span covers the moment of recording; span duration is not meaningful here and can be set to zero or a nominal value.

### Endpoint & Protocol

The plugin uses OTLP/HTTP only (port 4318). gRPC is not supported — `@grpc/grpc-js` uses native bindings that cannot be bundled into a single JS file via tsup.

### Failure Behavior

If the OTLP endpoint is unreachable, spans are silently dropped. No error is surfaced to the user. The plugin must not crash OpenCode on export failure.

---

## Scope Boundaries

### In Scope

- Replace `src/sender.ts` with an OTLP span exporter
- Update `src/plugin.ts` to record spans instead of accumulating session counts
- Update `src/config.ts` to add/rename the OTLP endpoint field
- Update `src/types.ts` to remove or replace `SkillReport`
- Update `src/cli.ts` `config` command if endpoint field name changes
- Bundle `@opentelemetry/sdk-trace-node` and `@opentelemetry/exporter-trace-otlp-http` into `dist/plugin.js` via tsup

### Out of Scope

- Metrics (`@opentelemetry/sdk-metrics`)
- Log shipping
- Session-level parent spans or multi-level span hierarchies
- Grafana dashboard or Tempo query configuration
- Any change to the CLI's `setup` or `uninstall` commands

---

## Success Criteria

1. A skill invocation in OpenCode produces a visible span in Grafana Tempo within ~10 seconds
2. The span contains `session.id` and `skill.name` attributes queryable in Tempo
3. No OTEL-related error leaks to OpenCode's stdout/stderr
4. `dist/plugin.js` bundles cleanly (tsup handles the OTEL SDK without issues)
5. Existing tests pass or are updated to reflect the removed sender/session-state model

## Local Development Stack

A Docker Compose setup is provided so contributors can verify traces end-to-end without needing an existing Grafana deployment.

### Components

| Service | Image | Purpose |
|---|---|---|
| `tempo` | `grafana/tempo:2.7.2` | Receives OTLP/HTTP spans on `:4318`, stores traces |
| `grafana` | `grafana/grafana:latest` | UI at `http://localhost:3000`, pre-configured Tempo datasource |

No OTEL Collector middleman — the plugin sends directly to Tempo's OTLP receiver.

### Usage

```
docker compose -f docker/compose.yml up -d
```

Then configure lumen-cli to point at Tempo:

```
lumen-cli config --endpoint http://localhost:4318
```

Open Grafana at `http://localhost:3000` → Explore → Tempo datasource → search for `service.name = lumen-cli`.

### What is pre-configured

- Tempo datasource provisioned automatically (no manual setup in Grafana UI)
- Grafana anonymous access enabled (no login required for local dev)
- Tempo configured to accept OTLP/HTTP on port 4318

### Files

- `docker/compose.yml` — service definitions
- `docker/tempo.yaml` — Tempo configuration (OTLP receiver, local storage)
- `docker/grafana/provisioning/datasources/tempo.yaml` — Grafana datasource provisioning

### Scope

The compose file is a developer convenience tool. It is not required for plugin installation or production use. It lives in `docker/` at the repo root and is excluded from the npm package.

## Open Questions

- **Span timing**: Should the span start time be the moment `tool.execute.after` fires, or should a `tool.execute.before` hook be added to capture the actual start time? Adding `before` would require correlating per-invocation state across both hooks and depends on whether OpenCode provides a stable invocation ID in both payloads. If it does not, `before`/`after` correlation is not possible and spans default to zero-duration at recording time.
- **TracerProvider shutdown**: With spans emitted immediately, exit-time flushing via `sendSync` is no longer needed. However, `TracerProvider.shutdown()` must still be called on `beforeExit` / `SIGINT` to flush any spans buffered by the OTEL SDK. The exit handlers should be updated rather than removed.
- **Session idle / deleted hooks**: With spans emitted immediately, the `session.idle` debounce and `session.deleted` state cleanup are no longer needed for data delivery. They can be removed, simplifying the plugin significantly.

---

## Reference

- Reference implementation: [pai4451/opencode-telemetry-plugin](https://github.com/pai4451/opencode-telemetry-plugin) — full-featured OTEL plugin with metrics, LOC tracking, and traces. Useful for OTEL SDK initialization patterns and OTLP exporter config.
- Existing plugin code: `src/plugin.ts`, `src/sender.ts`, `src/config.ts`, `src/types.ts`
