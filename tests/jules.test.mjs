import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

import { getJulesAvailability, parseRepoFromOrigin } from "../plugins/jules/scripts/lib/jules.mjs";

function runGit(args, cwd) {
  return spawnSync("git", args, { cwd, encoding: "utf8" });
}

test("jules: getJulesAvailability probes `gh --version`", () => {
  const result = getJulesAvailability();
  assert.equal(typeof result.available, "boolean");
  assert.equal(typeof result.detail, "string");
});

test("jules: parseRepoFromOrigin extracts owner/repo from ssh URL", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "jules-git-"));
  try {
    runGit(["init", "--quiet"], tmp);
    runGit(["remote", "add", "origin", "git@github.com:AtiwitchJ/example.git"], tmp);
    const result = parseRepoFromOrigin(tmp);
    assert.deepEqual(result, { owner: "AtiwitchJ", repo: "example" });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("jules: parseRepoFromOrigin handles https URL", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "jules-git-"));
  try {
    runGit(["init", "--quiet"], tmp);
    runGit(["remote", "add", "origin", "https://github.com/AtiwitchJ/example.git"], tmp);
    const result = parseRepoFromOrigin(tmp);
    assert.deepEqual(result, { owner: "AtiwitchJ", repo: "example" });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("jules: parseRepoFromOrigin returns null when no git", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "jules-git-"));
  try {
    const result = parseRepoFromOrigin(tmp);
    assert.equal(result, null);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});