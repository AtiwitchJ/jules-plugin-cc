---
name: jules-cli-runtime
description: Operational guidance for calling the Jules autonomous coding agent from this plugin's companion script.
---

# Jules CLI runtime

The Jules plugin wraps **Google Jules** ([jules.google](https://jules.google/)), an autonomous coding agent that picks up work from GitHub issues tagged with the `jules` label. Unlike other plugins in this collection, Jules does not expose a local CLI binary — the companion shells out to `gh` to create and inspect GitHub issues.

## Invocation shape

The companion does **not** shell out to a binary called `jules`. Instead it uses:

```
gh issue create \
  --repo <owner>/<repo> \
  --label jules \
  --title "<task title>" \
  --body "@jules\n\n## Task\n<the user's prompt>\n\n## Context\n- Working directory: <cwd>\n- Triggered via: agents-plugin-cc jules plugin"
```

For status:

```
gh issue list \
  --repo <owner>/<repo> \
  --label jules \
  --state all \
  --limit 1 \
  --json number,title,state,url,updatedAt
```

## Authentication

Jules itself authenticates against Google/GitHub on its own. The companion just needs:

- `gh` CLI installed (https://cli.github.com/)
- `gh auth login` completed for the target repository
- The `jules` label created in that repo: `gh label create jules --color 0E8A16`

## Cross-agent delegation

The companion supports `--delegate-to=<agent>` (kilo, claude, openclaw, opencode, antigravity, cursor, hermes, jules) which forwards the task to another companion script instead of creating a Jules issue.

## Why not implement `lib/jules.mjs` as a CLI wrapper?

Because there is no local `jules` binary. The companion wraps `gh`, which is the closest equivalent. If Google ships a Jules CLI in the future, replace `GH_BINARY` and adjust the spawn calls.