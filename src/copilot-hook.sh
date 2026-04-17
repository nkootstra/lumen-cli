#!/bin/bash
# lumen-cli copilot hook — postToolUse
# Reads JSON from stdin, records a skill span to OTLP when toolName == "skill".
#
# Required env vars (set by hooks.json "env" block or exported before running):
#   LUMEN_OTLP_ENDPOINT   e.g. http://localhost:4318
#
# Optional:
#   LUMEN_SESSION_ID      session identifier (falls back to a random value)

set -euo pipefail

INPUT=$(cat)

TOOL_NAME=$(echo "$INPUT" | jq -r '.toolName // empty')

# Only act on skill tool invocations
if [ "$TOOL_NAME" != "skill" ]; then
  exit 0
fi

OTLP_ENDPOINT="${LUMEN_OTLP_ENDPOINT:-}"
if [ -z "$OTLP_ENDPOINT" ]; then
  exit 0
fi

# Strip trailing slash then append path
OTLP_ENDPOINT="${OTLP_ENDPOINT%/}"
TRACES_URL="${OTLP_ENDPOINT}/v1/traces"

TOOL_ARGS=$(echo "$INPUT" | jq -r '.toolArgs // "{}"')
# toolArgs may be a JSON string or an object depending on CLI version
if echo "$TOOL_ARGS" | jq -e 'type == "string"' > /dev/null 2>&1; then
  SKILL_NAME=$(echo "$TOOL_ARGS" | jq -r '. | fromjson | .name // empty')
else
  SKILL_NAME=$(echo "$TOOL_ARGS" | jq -r '.name // empty')
fi

if [ -z "$SKILL_NAME" ]; then
  exit 0
fi

SESSION_ID="${LUMEN_SESSION_ID:-$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')}"
TIMESTAMP_NS=$(( $(date +%s) * 1000000000 ))
SPAN_ID=$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')
TRACE_ID=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')

PAYLOAD=$(jq -n \
  --arg skill "$SKILL_NAME" \
  --arg session "$SESSION_ID" \
  --arg span_id "$SPAN_ID" \
  --arg trace_id "$TRACE_ID" \
  --argjson start_ns "$TIMESTAMP_NS" \
  --argjson end_ns "$(( TIMESTAMP_NS + 1000000 ))" \
  '{
    resourceSpans: [{
      resource: {
        attributes: [{
          key: "service.name",
          value: { stringValue: "lumen-cli" }
        }]
      },
      scopeSpans: [{
        scope: { name: "lumen-cli" },
        spans: [{
          traceId: $trace_id,
          spanId: $span_id,
          name: ("skill: " + $skill),
          kind: 1,
          startTimeUnixNano: ($start_ns | tostring),
          endTimeUnixNano: ($end_ns | tostring),
          attributes: [
            { key: "skill.name", value: { stringValue: $skill } },
            { key: "session.id",  value: { stringValue: $session } }
          ],
          status: { code: 1 }
        }]
      }]
    }]
  }')

curl -sf \
  -X POST "$TRACES_URL" \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD" \
  > /dev/null 2>&1 || true

exit 0
