# Jules plugin for Claude Code and Codex

This plugin delegates coding tasks to **Google Jules** ([jules.google](https://jules.google/)),
an autonomous coding agent that picks up work from GitHub issues tagged with the `jules` label.

Unlike other plugins in this collection, Jules does not expose a local CLI. The companion
shells out to the GitHub CLI (`gh`) to create issues — that's how you assign work to Jules.

## What You Get (once implemented)

- `/jules:setup` to verify `gh` CLI + authentication
- `/jules:rescue` to create a Jules issue for a task
- `/jules:status` to show the latest Jules issue
- `--delegate-to=<agent>` flag for cross-agent routing

## Requirements

- **`gh` CLI** installed locally. Install from https://cli.github.com/
- Authentication: run `gh auth login`
- **Node.js 18.18 or later**

## Installing the scaffold

```bash
/plugin marketplace add <your-org>/jules-plugin-cc
/plugin install jules@agents-plugin-cc-jules
```

## How it works

1. User runs `/jules:rescue "fix the failing test"`.
2. The companion resolves the repo from `git remote get-url origin`.
3. It runs `gh issue create --repo <owner>/<repo> --label jules --title "..." --body "..."`.
4. Jules (Google's cloud agent) sees the new issue and starts a plan.
5. Jules clones the repo, makes the change, and opens a PR.
6. You review and merge the PR on GitHub.

The companion only creates the issue. Progress is monitored on GitHub directly.

## Implementing the plugin

The plugin is **already implemented** as of v0.1.0:
- `plugins/jules/scripts/lib/jules.mjs` — wraps `gh` to create Jules issues
- `plugins/jules/scripts/jules-companion.mjs` — dispatcher with setup/task/status
- `--delegate-to=<agent>` flag for cross-agent routing (full list of agents)

To customize: edit `lib/jules.mjs` to change issue body format, label name, or assignment
behavior.

## Reference

See `../kilo-plugin-cc/` for the canonical companion pattern that Jules' script follows.

## License

Apache-2.0