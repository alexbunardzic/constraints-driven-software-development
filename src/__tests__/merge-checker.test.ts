import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { parseAclFile } from "../acl/parser.js";
import { compileConstraints } from "../compiler/constraint-compiler.js";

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

function createMergeConflictRepo(illegalResolution: boolean): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "ai-harness-merge-test-"));
  reposToClean.push(root);

  git(root, ["init"]);
  git(root, ["config", "user.name", "AI Harness"]);
  git(root, ["config", "user.email", "ai-harness@example.com"]);
  git(root, ["checkout", "-b", "main"]);

  writeFile(root, "architecture.acl", "merge conflicts against main must preserve target branch changes\n");
  writeFile(
    root,
    "src/pricing.ts",
    [
      "export function price() {",
      '  const value = "base";',
      "  return value;",
      "}",
      ""
    ].join("\n")
  );

  git(root, ["add", "."]);
  git(root, ["commit", "-m", "base"]);

  git(root, ["checkout", "-b", "feature"]);
  writeFile(
    root,
    "src/pricing.ts",
    [
      "export function price() {",
      '  const value = "feature";',
      "  return value;",
      "}",
      ""
    ].join("\n")
  );
  git(root, ["add", "src/pricing.ts"]);
  git(root, ["commit", "-m", "feature change"]);

  git(root, ["checkout", "main"]);
  writeFile(
    root,
    "src/pricing.ts",
    [
      "export function price() {",
      '  const value = "main";',
      "  return value;",
      "}",
      ""
    ].join("\n")
  );
  git(root, ["add", "src/pricing.ts"]);
  git(root, ["commit", "-m", "main change"]);

  git(root, ["checkout", "feature"]);
  try {
    git(root, ["merge", "main"]);
  } catch {
    // Expected: the branches edit the same line, so Git stops for manual resolution.
  }

  writeFile(
    root,
    "src/pricing.ts",
    illegalResolution
      ? [
          "export function price() {",
          '  const value = "feature";',
          "  return value;",
          "}",
          ""
        ].join("\n")
      : [
          "export function price() {",
          '  const value = "main";',
          '  return `${value}:feature`;',
          "}",
          ""
        ].join("\n")
  );

  git(root, ["add", "src/pricing.ts"]);
  git(root, ["commit", "-m", "merge main into feature"]);

  return root;
}

afterEach(() => {
  while (reposToClean.length > 0) {
    const repo = reposToClean.pop();
    if (repo) rmSync(repo, { recursive: true, force: true });
  }
});

describe("merge conflict preservation rules", () => {
  test("flags merge resolutions that drop target branch changes", async () => {
    const root = createMergeConflictRepo(true);
    const acl = parseAclFile(path.join(root, "architecture.acl"));
    expect(acl.errors).toEqual([]);

    const result = await compileConstraints(root, acl.model);

    expect(result.violations.some((violation) => violation.type === "illegal_merge_resolution")).toBe(
      true
    );
    expect(result.violations.some((violation) => violation.category === "change")).toBe(true);
    expect(result.generatedTestSource).toContain(
      "merge conflicts against main preserve target branch changes"
    );
  });

  test("accepts merge resolutions that preserve target branch changes", async () => {
    const root = createMergeConflictRepo(false);
    const acl = parseAclFile(path.join(root, "architecture.acl"));
    const result = await compileConstraints(root, acl.model);

    expect(result.violations.some((violation) => violation.type === "illegal_merge_resolution")).toBe(
      false
    );
  });
});
