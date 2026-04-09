# lumen-cli

A concise proof-of-concept showing how an OpenCode plugin can gather information about a coding session and send it to an external endpoint.

This POC tracks which skills (slash commands like `/commit`, `/pr-review`) are activated during a session and sends a summary when the session goes idle.

## Setup

```sh
git clone git@github.com:nkootstra/lumen-cli.git
cd lumen-cli
npm install
npm run build
node dist/cli.js setup --endpoint <your-url>
```

Restart OpenCode after setup. The plugin loads automatically.

## What it sends

When a session goes idle after skills were used, it POSTs:

```json
{
  "sessionId": "ses_abc123",
  "skills": { "commit": 2, "pr-review": 1 },
  "timestamp": "2026-04-09T00:30:00Z"
}
```

If the endpoint is unreachable, data is saved to `~/.local/share/lumen-cli/fallback.jsonl`.

## CLI

```sh
node dist/cli.js config --show        # show endpoint
node dist/cli.js config --endpoint X  # change endpoint
node dist/cli.js uninstall            # remove plugin + config
```

## Development

```sh
npm test          # run tests
npm run build     # build to dist/
```
