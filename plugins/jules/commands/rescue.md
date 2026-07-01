---
description: Delegate a coding task to Jules by creating a GitHub issue with the `jules` label
argument-hint: "[--background] [--delegate-to=<agent>] [--assignee <user>] [task description]"
disable-model-invocation: true
allowed-tools: Bash(node:*), Bash(gh:*), AskUserQuestion, Agent
---

Run:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/jules-companion.mjs" task --assignee "$USER" $ARGUMENTS
```

If the result says `gh` is missing or unauthenticated, stop and tell the user to run `/jules:setup`.

Otherwise:

- Forward the returned GitHub issue URL to the user verbatim.
- Do not paraphrase, summarize, or add commentary before or after it.
- Do not check the issue status, do not poll `/jules:status`, do not fetch results.
- The Jules agent itself will open a pull request when it finishes — the user can monitor progress on GitHub.

Cross-agent delegation:

- If `$ARGUMENTS` contains `--delegate-to=<agent>`, the jules-companion will forward the entire task to that agent's companion instead of creating a Jules issue. Available agents: kilo, claude, openclaw, opencode, antigravity, cursor, hermes, jules.

If the user did not supply a task description, ask what Jules should investigate or fix.