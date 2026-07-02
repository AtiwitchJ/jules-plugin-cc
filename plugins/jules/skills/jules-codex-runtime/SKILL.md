---
name: jules-codex-runtime
description: Use when Codex should run Jules plugin setup, task, status, or rescue commands from this installed plugin.
---

# Jules Codex Runtime

Use the companion script bundled with this plugin. Resolve the plugin root as the directory two levels above this `SKILL.md`, then run:

```bash
node "<plugin-root>/scripts/jules-companion.mjs" setup --json
node "<plugin-root>/scripts/jules-companion.mjs" task "<prompt>"
node "<plugin-root>/scripts/jules-companion.mjs" status "<job-id>"
```

Return the companion stdout verbatim when it succeeds. If it reports that the GitHub CLI or Jules repository setup is missing, show the setup output and ask the user to complete the listed next step.
