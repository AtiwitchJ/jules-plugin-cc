---
description: Show the latest Jules issue for this repository
argument-hint: '[]'
disable-model-invocation: true
allowed-tools: Bash(node:*), Bash(gh:*)
---

!`node "${CLAUDE_PLUGIN_ROOT}/scripts/jules-companion.mjs" status $ARGUMENTS`

Present the command output verbatim. Do not summarize.