# lumen-cli

A concise proof-of-concept showing how an OpenCode plugin can emit OpenTelemetry traces for skill usage.

Each skill invocation (slash commands like `/commit`, `/pr-review`, `/ce:plan`) becomes an OTLP trace span sent directly to a Tempo-compatible endpoint.

## Setup

```sh
git clone git@github.com:nkootstra/lumen-cli.git
cd lumen-cli
npm install
npm run build
node dist/cli.js setup --endpoint http://localhost:4318
```

Restart OpenCode after setup. The plugin loads automatically.

## Configuration

The CLI stores the OTLP endpoint in `~/.config/lumen-cli/config.json` as `otlpEndpoint`.

```sh
node dist/cli.js config --show                     # show current OTLP endpoint
node dist/cli.js config --endpoint http://host:4318
node dist/cli.js uninstall                         # remove plugin + config
```

`OTEL_EXPORTER_OTLP_ENDPOINT`, when set, overrides the configured `otlpEndpoint` value.

If you already had an older config file with the legacy `endpoint` key, rerun `node dist/cli.js config --endpoint http://host:4318` once to migrate to `otlpEndpoint`.

## What it sends

Each skill invocation emits one OTLP trace span with:

- Span name: `skill: <name>`
- `service.name = lumen-cli`
- `skill.name = <name>`
- `session.id = <session id>`

Spans are emitted immediately on `tool.execute.after` for the `skill` tool. There is no session summary payload and no JSONL fallback.

## Local Development Stack

You can run Grafana + Tempo locally to verify traces end-to-end:

```sh
docker compose -f docker/compose.yml up -d
node dist/cli.js config --endpoint http://localhost:4318
```

Then open:

- Grafana: `http://localhost:3000`
- Tempo datasource: already provisioned

In Grafana Explore, query for `service.name = lumen-cli` after invoking a few OpenCode skills.

### Included files

- `docker/compose.yml` - local Grafana + Tempo stack
- `docker/tempo.yaml` - Tempo config with OTLP/HTTP receiver
- `docker/grafana/provisioning/datasources/tempo.yaml` - auto-provisioned Tempo datasource

## Development

```sh
npm test
npm run typecheck
npm run build
```
