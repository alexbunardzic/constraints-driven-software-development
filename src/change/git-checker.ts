import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import type { AclModel } from "../acl/types.js";
import type { Violation } from "../compiler/types.js";

interface MergeCommitContext {
  mergeCommit: string;
  localParent: string;
  targetParent: string;
  mergeBase: string;
}

function stringifyRule(targetBranch: string): string {
  return `merge conflicts against ${targetBranch} must preserve target branch changes`;
}

function runGit(args: string[], cwd: string): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8"
  }).trim();
}

function tryGit(args: string[], cwd: string) {
  return spawnSync("git", args, {
    cwd,
    encoding: "utf8"
  });
}

function isGitRepository(projectRoot: string): boolean {
  const result = tryGit(["rev-parse", "--is-inside-work-tree"], projectRoot);
  return result.status === 0 && result.stdout.trim() === "true";
}

function refExists(projectRoot: string, ref: string): boolean {
  return tryGit(["rev-parse", "--verify", ref], projectRoot).status === 0;
}

function isAncestor(projectRoot: string, ancestor: string, descendant: string): boolean {
  return tryGit(["merge-base", "--is-ancestor", ancestor, descendant], projectRoot).status === 0;
}

function listChangedFiles(projectRoot: string, fromRef: string, toRef: string): string[] {
  const output = runGit(["diff", "--name-only", `${fromRef}..${toRef}`], projectRoot);
  return output ? output.split(/\r?\n/).filter(Boolean) : [];
}

function showFileAtRef(projectRoot: string, ref: string, filePath: string): string | null {
  const result = tryGit(["show", `${ref}:${filePath}`], projectRoot);
  return result.status === 0 ? result.stdout : null;
}

function normalizeLines(content: string): string[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function extractTargetConflictBlocks(conflictedText: string): string[][] {
  const lines = conflictedText.split(/\r?\n/);
  const blocks: string[][] = [];
  let state: "normal" | "local" | "target" = "normal";
  let currentTarget: string[] = [];

  for (const line of lines) {
    if (line.startsWith("<<<<<<< ")) {
      state = "local";
      currentTarget = [];
      continue;
    }

    if (line.startsWith("=======") && state === "local") {
      state = "target";
      continue;
    }

    if (line.startsWith(">>>>>>> ") && state === "target") {
      blocks.push(currentTarget);
      currentTarget = [];
      state = "normal";
      continue;
    }

    if (state === "target") {
      currentTarget.push(line);
    }
  }

  return blocks;
}

function simulateConflict(localContent: string, baseContent: string, targetContent: string): string | null {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), "ai-harness-merge-"));
  const localPath = path.join(tempDir, "local.txt");
  const basePath = path.join(tempDir, "base.txt");
  const targetPath = path.join(tempDir, "target.txt");

  writeFileSync(localPath, localContent, "utf8");
  writeFileSync(basePath, baseContent, "utf8");
  writeFileSync(targetPath, targetContent, "utf8");

  try {
    const result = spawnSync(
      "git",
      ["merge-file", "-p", "-L", "local", "-L", "base", "-L", "target", localPath, basePath, targetPath],
      {
        encoding: "utf8"
      }
    );

    if (result.status === 1) return result.stdout;
    if (result.status === 0) return null;
    return null;
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

function listRelevantMergeCommits(projectRoot: string, targetBranch: string): MergeCommitContext[] {
  if (!isGitRepository(projectRoot) || !refExists(projectRoot, targetBranch)) return [];

  const branchBaseResult = tryGit(["merge-base", "HEAD", targetBranch], projectRoot);
  if (branchBaseResult.status !== 0) return [];

  const branchBase = branchBaseResult.stdout.trim();
  const history = runGit(["rev-list", "--merges", "--ancestry-path", `${branchBase}..HEAD`], projectRoot);
  const mergeCommits = history ? history.split(/\r?\n/).filter(Boolean) : [];
  const contexts: MergeCommitContext[] = [];

  for (const mergeCommit of mergeCommits) {
    const lineage = runGit(["rev-list", "--parents", "-n", "1", mergeCommit], projectRoot).split(" ");
    const parents = lineage.slice(1);
    if (parents.length < 2) continue;

    const targetParents = parents.filter((parent) => isAncestor(projectRoot, parent, targetBranch));
    if (targetParents.length !== 1) continue;

    const targetParent = targetParents[0];
    const localParent = parents.find((parent) => parent !== targetParent);
    if (!localParent) continue;

    contexts.push({
      mergeCommit,
      localParent,
      targetParent,
      mergeBase: runGit(["merge-base", localParent, targetParent], projectRoot)
    });
  }

  return contexts;
}

function conflictViolationsForCommit(
  projectRoot: string,
  targetBranch: string,
  ctx: MergeCommitContext
): Violation[] {
  const violations: Violation[] = [];
  const localFiles = new Set(listChangedFiles(projectRoot, ctx.mergeBase, ctx.localParent));
  const targetFiles = new Set(listChangedFiles(projectRoot, ctx.mergeBase, ctx.targetParent));
  const overlappingFiles = [...localFiles].filter((filePath) => targetFiles.has(filePath));

  for (const filePath of overlappingFiles) {
    const baseContent = showFileAtRef(projectRoot, ctx.mergeBase, filePath);
    const localContent = showFileAtRef(projectRoot, ctx.localParent, filePath);
    const targetContent = showFileAtRef(projectRoot, ctx.targetParent, filePath);
    const resolvedContent = showFileAtRef(projectRoot, ctx.mergeCommit, filePath) ?? "";

    if (baseContent === null || localContent === null || targetContent === null) continue;
    if ([baseContent, localContent, targetContent, resolvedContent].some((content) => content.includes("\u0000"))) {
      continue;
    }

    const conflictedText = simulateConflict(localContent, baseContent, targetContent);
    if (!conflictedText) continue;

    const resolvedLines = new Set(normalizeLines(resolvedContent));
    const targetBlocks = extractTargetConflictBlocks(conflictedText);

    targetBlocks.forEach((block, index) => {
      const substantiveLines = normalizeLines(block.join("\n"));
      if (substantiveLines.length === 0) return;
      if (!substantiveLines.every((line) => !resolvedLines.has(line))) return;

      violations.push({
        type: "illegal_merge_resolution",
        category: "change",
        rule: stringifyRule(targetBranch),
        message: `${filePath} resolves merge commit ${ctx.mergeCommit.slice(0, 7)} by dropping target branch changes from conflict block ${index + 1}`,
        file: filePath,
        component: filePath,
        metadata: {
          mergeCommit: ctx.mergeCommit,
          targetBranch,
          targetParent: ctx.targetParent,
          localParent: ctx.localParent,
          conflictBlock: index + 1,
          droppedTargetLines: substantiveLines.slice(0, 5)
        }
      });
    });
  }

  return violations;
}

export function checkGitChangeConstraints(projectRoot: string, acl: AclModel): Violation[] {
  const mergeRules = acl.statements.filter((statement) => statement.kind === "merge_conflict_preserve");
  if (mergeRules.length === 0) return [];

  const violations: Violation[] = [];

  for (const rule of mergeRules) {
    const contexts = listRelevantMergeCommits(projectRoot, rule.targetBranch);
    for (const ctx of contexts) {
      violations.push(...conflictViolationsForCommit(projectRoot, rule.targetBranch, ctx));
    }
  }

  return violations;
}
