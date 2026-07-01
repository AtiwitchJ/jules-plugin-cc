#!/usr/bin/env node
/**
 * jules-companion - dispatcher for the Jules plugin.
 *
 * Jules (https://jules.google/) is Google's autonomous coding agent that picks up
 * work from GitHub issues tagged `jules`. This companion wraps the GitHub CLI
 * (`gh`) to create those issues and track their state.
 *
 * Supports cross-agent delegation via `--delegate-to=<agent>`.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

import { parseArgs, splitRawArgumentString } from "./lib/args.mjs";
import {
  ensureJulesAvailable,
  getJulesAuthStatus,
  getJulesAvailability,
  runJules
} from "./lib/jules.mjs";
import { resolveWorkspaceRoot } from "./lib/workspace.mjs";

const ROOT_DIR = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

const KNOWN_COMPANIONS = {
  kilo: "kilo-plugin-cc",
  claude: "claude-plugin-cc",
  openclaw: "openclaw-plugin-cc",
  opencode: "opencode-plugin-cc",
  antigravity: "antigravity-plugin-cc",
  cursor: "cursor-plugin-cc",
  hermes: "hermes-plugin-cc",
  jules: "jules-plugin-cc"
};

function resolveCompanionScript(agent) {
  const repo = KNOWN_COMPANIONS[agent];
  if (!repo) {
    throw new Error(`Unknown agent "${agent}". Known: ${Object.keys(KNOWN_COMPANIONS).join(", ")}`);
  }
  const candidates = [
    path.join("D:\\mind", repo, "plugins", agent, "scripts", `${agent}-companion.mjs`),
    path.join(process.cwd(), "..", repo, "plugins", agent, "scripts", `${agent}-companion.mjs`),
    path.resolve(ROOT_DIR, "..", "..", "..", "..", repo, "plugins", agent, "scripts", `${agent}-companion.mjs`)
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    `Could not find ${agent}-companion.mjs. Tried:\n  ${candidates.join("\n  ")}`
  );
}

function delegateToAgent(agent, argv) {
  const script = resolveCompanionScript(agent);
  const result = spawnSync(process.execPath, [script, ...argv], {
    stdio: "inherit",
    env: process.env,
    cwd: process.cwd()
  });
  if (typeof result.status === "number") process.exit(result.status);
  process.exit(result.error ? 1 : 0);
}

function printUsage() {
  console.log(
    [
      "Usage:",
      "  node scripts/jules-companion.mjs setup [--json]",
      "  node scripts/jules-companion.mjs task [--background] [--delegate-to=<agent>] [--assignee <user>] [prompt]",
      "  node scripts/jules-companion.mjs status [job-id] [--json]",
      `Known agents for --delegate-to: ${Object.keys(KNOWN_COMPANIONS).join(", ")}`
    ].join("\n")
  );
}

function outputResult(value, asJson) {
  if (asJson) {
    console.log(JSON.stringify(value, null, 2));
  } else {
    process.stdout.write(typeof value === "string" ? value : `${value}\n`);
  }
}

function normalizeArgv(argv) {
  if (argv.length === 1) return splitRawArgumentString(argv[0] ?? "");
  return argv;
}

function parseCommandInput(argv, config = {}) {
  return parseArgs(normalizeArgv(argv), { ...config });
}

function resolveCommandCwd(options = {}) {
  return options.cwd ? path.resolve(process.cwd(), options.cwd) : process.cwd();
}

function firstMeaningfulLine(text, fallback) {
  const line = String(text ?? "")
    .split(/\r?\n/)
    .map((value) => value.trim())
    .find(Boolean);
  return line ?? fallback;
}

async function handleSetup(argv) {
  const { options } = parseCommandInput(argv, {
    valueOptions: ["cwd"],
    booleanOptions: ["json"]
  });
  const cwd = resolveCommandCwd(options);
  const julesStatus = getJulesAvailability(cwd);
  const authStatus = await getJulesAuthStatus(cwd);

  const nextSteps = [];
  if (!julesStatus.available) {
    nextSteps.push(julesStatus.detail);
  }
  if (julesStatus.available && !authStatus.loggedIn) {
    nextSteps.push("Run `gh auth login` to authenticate with GitHub.");
  }
  if (julesStatus.available && authStatus.loggedIn) {
    nextSteps.push("Add the `jules` label to your repository issues: `gh label create jules --color 0E8A16`.");
  }

  const report = {
    ready: julesStatus.available && authStatus.loggedIn,
    jules: julesStatus,
    auth: authStatus,
    workspaceRoot: resolveWorkspaceRoot(cwd),
    nextSteps
  };

  const lines = [
    "# Jules setup",
    `- GitHub CLI: ${julesStatus.available ? "ready" : "missing"} (${julesStatus.detail})`,
    `- Authentication: ${authStatus.loggedIn ? "logged in" : "not signed in"} (${authStatus.detail})`,
    `- Workspace: \`${report.workspaceRoot}\``
  ];
  if (nextSteps.length) {
    lines.push("", "## Next steps");
    for (const step of nextSteps) lines.push(`- ${step}`);
  }
  outputResult(options.json ? report : `${lines.join("\n")}\n`, options.json);
}

async function handleTask(argv) {
  const { options, positionals } = parseCommandInput(argv, {
    valueOptions: ["cwd", "prompt-file", "delegate-to", "assignee"],
    booleanOptions: ["json", "background"]
  });

  if (options["delegate-to"]) {
    const agent = String(options["delegate-to"]);
    const subcommand = process.argv[2];
    const remaining = process.argv.slice(3).filter((arg) => !arg.startsWith("--delegate-to=") && arg !== "--delegate-to");
    delegateToAgent(agent, [subcommand, ...remaining]);
    return;
  }

  const cwd = resolveCommandCwd(options);
  const prompt = (() => {
    if (options["prompt-file"]) {
      return fs.readFileSync(path.resolve(cwd, options["prompt-file"]), "utf8");
    }
    const positionalPrompt = positionals.join(" ");
    return positionalPrompt || (fs.readFileSync(0, "utf8") || "").trim();
  })();

  ensureJulesAvailable();

  const result = await runJules(cwd, {
    prompt,
    title: options.title ?? null,
    assignee: options.assignee ?? null
  });

  const rendered = [
    "# Jules task submitted",
    result.issueUrl ? `- Issue URL: ${result.issueUrl}` : "- Issue created (URL not parsed).",
    `- Repository: \`${result.repo.owner}/${result.repo.repo}\``,
    `- Title: ${result.title}`
  ].join("\n") + "\n";

  const summary = result.issueUrl ?? "Jules task submitted.";

  outputResult(
    options.json
      ? { status: "queued", issueUrl: result.issueUrl, repo: result.repo, title: result.title, summary }
      : rendered,
    options.json
  );
}

async function handleStatus(argv) {
  const { options } = parseCommandInput(argv, {
    valueOptions: ["cwd"],
    booleanOptions: ["json"]
  });
  const cwd = resolveCommandCwd(options);
  const { findLatestResumableSession } = await import("./lib/jules.mjs");
  const session = await findLatestResumableSession(cwd);
  const payload = { available: Boolean(session), session };
  const rendered = session
    ? `Latest Jules issue: #${session.id} (${session.state}) — ${session.title}\nURL: ${session.url}\n`
    : "No Jules issues found for this repository.\n";
  outputResult(options.json ? payload : rendered, options.json);
}

async function main() {
  const [subcommand, ...argv] = process.argv.slice(2);
  if (!subcommand || subcommand === "help" || subcommand === "--help") {
    printUsage();
    return;
  }
  switch (subcommand) {
    case "setup":
      await handleSetup(argv);
      break;
    case "task":
      await handleTask(argv);
      break;
    case "status":
      await handleStatus(argv);
      break;
    default:
      throw new Error(`Unknown subcommand: ${subcommand}`);
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});