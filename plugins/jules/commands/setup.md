---
description: Check whether the GitHub CLI is ready and authenticated for Jules delegation
argument-hint: '[]'
disable-model-invocation: true
allowed-tools: Bash(node:*), Bash(gh:*), Bash(npm:*), AskUserQuestion
---

Run:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/jules-companion.mjs" setup --json $ARGUMENTS
```

If the result says the GitHub CLI is missing:
- Use `AskUserQuestion` exactly once to ask whether Claude should install the GitHub CLI.
  - `Install GitHub CLI (Recommended)`
  - `Skip for now`
- If the user chooses install, run:

```bash
winget install --id GitHub.cli 2>&1 || (echo "winget not available; install from https://cli.github.com/" && exit 1)
```

- Then rerun:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/jules-companion.mjs" setup --json $ARGUMENTS
```

If the GitHub CLI is available but unauthenticated:
- Use `AskUserQuestion` exactly once to ask whether Claude should run `gh auth login`.
  - `Run gh auth login (Recommended)`
  - `Skip for now`

If the GitHub CLI is authenticated but the `jules` label is missing on the repository:
- Tell the user to run:

```bash
gh label create jules --color 0E8A16 --description "Tasks delegated to Jules"
```

Output rules:
- Present the final setup output to the user.
- If install/auth was skipped, present the original setup output.