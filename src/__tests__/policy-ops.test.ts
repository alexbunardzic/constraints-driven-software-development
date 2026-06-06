import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { renderAssembledAcl } from "../policy/assembler.js";
import { checkGlobalRuleVersionGuard } from "../policy/version-guard.js";

const reposToClean: string[] = [];

function git(cwd: string, args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8"
  }).trim();
}

function writeFile(root: string, relativePath: string, content: string) {
  const fullPath = path.join(root, relativePath);
  mkdirSync(path.dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, content, "utf8");
}

function createPolicyRepo({
  changeGlobal,
  bumpVersion
}: {
  changeGlobal: boolean;
  bumpVersion: boolean;
}): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "ai-harness-policy-"));
  reposToClean.push(root);

  git(root, ["init"]);
  git(root, ["config", "user.name", "AI Harness"]);
  git(root, ["config", "user.email", "ai-harness@example.com"]);
  git(root, ["checkout", "-b", "main"]);

  writeFile(root, "architecture.global.acl", "merge conflicts against main must preserve target branch changes\n");
  writeFile(root, "architecture.version.json", '{ "globalRulesVersion": "1.0.0" }\n');
  writeFile(root, "architecture.local.acl", "events must be async\n");
  git(root, ["add", "."]);
  git(root, ["commit", "-m", "base policy"]);

  git(root, ["checkout", "-b", "feature"]);
  if (changeGlobal) {
    writeFile(
      root,
      "architecture.global.acl",
      [
        "merge conflicts against main must preserve target branch changes",
        "domain has no dependencies",
        ""
      ].join("\n")
    );
    git(root, ["add", "architecture.global.acl"]);
  }

  if (bumpVersion) {
    writeFile(root, "architecture.version.json", '{ "globalRulesVersion": "1.1.0" }\n');
    git(root, ["add", "architecture.version.json"]);
  }

  if (changeGlobal || bumpVersion) {
    git(root, ["commit", "-m", "update policy"]);
  }

  return root;
}

afterEach(() => {
  while (reposToClean.length > 0) {
    const repo = reposToClean.pop();
    if (repo) rmSync(repo, { recursive: true, force: true });
  }
});

describe("policy operations", () => {
  test("renders global and local policy into the generated acl", () => {
    const output = renderAssembledAcl("layer domain\n", "events must be async\n");

    expect(output).toContain("# GENERATED FILE. Do not edit directly.");
    expect(output).toContain("layer domain");
    expect(output).toContain("events must be async");
  });

  test("fails when hardened rules change without a version bump", () => {
    const repo = createPolicyRepo({ changeGlobal: true, bumpVersion: false });
    const result = checkGlobalRuleVersionGuard({
      repoRoot: repo,
      baseRef: "main"
    });

    expect(result.ok).toBe(false);
    expect(result.globalChanged).toBe(true);
    expect(result.versionChanged).toBe(false);
  });

  test("passes when hardened rules change with a version bump", () => {
    const repo = createPolicyRepo({ changeGlobal: true, bumpVersion: true });
    const result = checkGlobalRuleVersionGuard({
      repoRoot: repo,
      baseRef: "main"
    });

    expect(result.ok).toBe(true);
    expect(result.currentVersion).toBe("1.1.0");
    expect(result.previousVersion).toBe("1.0.0");
  });
});
