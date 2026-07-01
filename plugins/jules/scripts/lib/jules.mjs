import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { runCommand, binaryAvailable } from "./process.mjs";

const GH_BINARY = process.env.JULES_CLI ?? "gh";
const JULES_LABEL = "jules";

export function parseRepoFromOrigin(cwd) {
  try {
    const result = runCommand("git", ["remote", "get-url", "origin"], { cwd });
    if (result.error || result.status !== 0) return null;
    const url = result.stdout.trim();
    let match = /github\.com[:/]([^/]+)\/([^/.]+?)(?:\.git)?$/.exec(url);
    if (!match) {
      match = /^([^/]+)\/([^/.]+?)(?:\.git)?$/.exec(url);
    }
    if (!match) return null;
    return { owner: match[1], repo: match[2] };
  } catch {
    return null;
  }
}

function quoteForShell(arg) {
  if (typeof arg !== "string" || !/[\s"&|<>^()]/.test(arg)) return arg;
  return `"${arg.replace(/"/g, '\\"')}"`;
}

function spawnGh({ cwd, args, onProgress, logFile }) {
  return new Promise((resolve, reject) => {
    const useShell = process.platform === "win32";
    const finalArgs = useShell ? args.map(quoteForShell) : args;

    const child = spawn(GH_BINARY, finalArgs, {
      cwd,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      shell: useShell
    });

    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      stdout += text;
      if (onProgress) onProgress({ message: text.slice(0, 200), phase: "stdout" });
    });
    child.stderr.on("data", (chunk) => {
      const text = chunk.toString("utf8");
      stderr += text;
      if (logFile) fs.appendFileSync(logFile, `[stderr] ${text}`, "utf8");
      if (onProgress) {
        const tail = text.trim().split(/\r?\n/).pop() ?? "";
        onProgress({ message: tail, phase: "stderr" });
      }
    });
    child.on("error", (err) => reject(err));
    child.on("close", (status, signal) => resolve({ status: status ?? 0, signal, stdout, stderr }));
  });
}

export function getJulesAvailability(cwd) {
  const gh = binaryAvailable(GH_BINARY, ["--version"], { cwd });
  if (!gh.available) {
    return {
      available: false,
      detail: `\`${GH_BINARY}\` is not installed. Install GitHub CLI from https://cli.github.com/.`,
      source: "gh-cli"
    };
  }
  return { available: true, detail: `\`${GH_BINARY}\` found: ${gh.detail}`, source: "gh-cli" };
}

export async function getJulesAuthStatus(cwd) {
  const availability = getJulesAvailability(cwd);
  if (!availability.available) {
    return { available: false, loggedIn: false, detail: availability.detail, source: "gh-cli" };
  }
  const status = runCommand(GH_BINARY, ["auth", "status"], { cwd });
  if (status.error || status.status !== 0) {
    return {
      available: true,
      loggedIn: false,
      detail: `\`${GH_BINARY}\` found but not authenticated. Run \`${GH_BINARY} auth login\`.`,
      source: "gh-cli"
    };
  }
  const userMatch = /Logged in to [^ ]+ as ([^\s(]+)/.exec(status.stdout) ?? /as\s+([A-Za-z0-9_-]+)/.exec(status.stdout);
  const user = userMatch?.[1] ?? "unknown";
  return {
    available: true,
    loggedIn: true,
    detail: `Authenticated as ${user} on github.com.`,
    source: "gh-cli",
    user
  };
}

function buildIssueBody(prompt, cwd) {
  const summary = [
    "@jules",
    "",
    "## Task",
    prompt.trim(),
    "",
    "## Context",
    `- Working directory: \`${cwd}\``,
    `- Platform: \`${os.platform()} ${os.release()}\``,
    `- Triggered via: agents-plugin-cc jules plugin`
  ].join("\n");
  return summary;
}

/**
 * Submit a task to Jules by creating a GitHub issue with the "jules" label.
 *
 * Jules (https://jules.google/) is a cloud-based autonomous coding agent that picks up
 * work from GitHub issues tagged with the `jules` label. This companion creates the
 * issue and returns its URL for tracking.
 */
export async function runJules(cwd, options = {}) {
  const availability = getJulesAvailability(cwd);
  if (!availability.available) {
    throw new Error(availability.detail);
  }

  const repo = parseRepoFromOrigin(cwd);
  if (!repo) {
    throw new Error(
      `Could not parse GitHub repo from \`git remote get-url origin\` in ${cwd}. ` +
      `Make sure \`origin\` points to a github.com repository.`
    );
  }

  const prompt = (options.prompt ?? "").trim();
  if (!prompt) {
    throw new Error("A prompt is required for this jules run.");
  }

  const title = options.title?.trim() || prompt.split(/\r?\n/)[0].slice(0, 80) || "Jules task";
  const args = [
    "issue", "create",
    "--repo", `${repo.owner}/${repo.repo}`,
    "--label", JULES_LABEL,
    "--title", title,
    "--body", buildIssueBody(prompt, cwd)
  ];
  if (options.assignee) args.push("--assignee", options.assignee);

  const execution = await spawnGh({
    cwd,
    args,
    onProgress: options.onProgress,
    logFile: options.logFile ?? null
  });

  if (execution.status !== 0) {
    throw new Error(
      `\`${GH_BINARY} issue create\` failed (exit ${execution.status}): ${execution.stderr.trim() || execution.stdout.trim()}`
    );
  }

  const urlMatch = /(https:\/\/github\.com\/[^/]+\/[^/\s]+\/issues\/\d+)/.exec(execution.stdout);
  const issueUrl = urlMatch?.[1] ?? null;

  return {
    status: 0,
    issueUrl,
    repo,
    title,
    rawStdout: execution.stdout,
    stderr: execution.stderr
  };
}

export async function findLatestResumableSession(cwd) {
  const availability = getJulesAvailability(cwd);
  if (!availability.available) return null;

  const repo = parseRepoFromOrigin(cwd);
  if (!repo) return null;

  const result = runCommand(
    GH_BINARY,
    ["issue", "list", "--repo", `${repo.owner}/${repo.repo}`, "--label", JULES_LABEL, "--state", "all", "--limit", "1", "--json", "number,title,state,url,updatedAt"],
    { cwd }
  );
  if (!result.error && result.status === 0) {
    try {
      const parsed = JSON.parse(result.stdout);
      const issue = Array.isArray(parsed) ? parsed[0] : null;
      if (issue) {
        return { id: String(issue.number), url: issue.url, state: issue.state, title: issue.title };
      }
    } catch {
      // fall through
    }
  }
  return null;
}

export function ensureJulesAvailable() {
  const status = getJulesAvailability();
  if (!status.available) throw new Error(status.detail);
}

export { GH_BINARY, JULES_LABEL };