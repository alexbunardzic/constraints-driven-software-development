import { execFileSync, spawnSync } from "node:child_process";

export interface VersionGuardOptions {
  repoRoot: string;
  baseRef: string;
  globalPath?: string;
  versionPath?: string;
}

export interface VersionGuardResult {
  ok: boolean;
  changedFiles: string[];
  globalChanged: boolean;
  versionChanged: boolean;
  currentVersion?: string;
  previousVersion?: string;
  message: string;
}

function git(cwd: string, args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8"
  }).trim();
}

function tryGit(cwd: string, args: string[]) {
  return spawnSync("git", args, {
    cwd,
    encoding: "utf8"
  });
}

function showFileAtRef(cwd: string, ref: string, filePath: string): string | null {
  const result = tryGit(cwd, ["show", `${ref}:${filePath}`]);
  return result.status === 0 ? result.stdout : null;
}

function readVersionValue(content: string, sourceName: string): string {
  let parsed: unknown;

  try {
    parsed = JSON.parse(content);
  } catch (error) {
    throw new Error(`${sourceName} is not valid JSON: ${(error as Error).message}`);
  }

  if (
    typeof parsed !== "object" ||
    parsed === null ||
    typeof (parsed as { globalRulesVersion?: unknown }).globalRulesVersion !== "string"
  ) {
    throw new Error(`${sourceName} must contain a string field named 'globalRulesVersion'`);
  }

  return (parsed as { globalRulesVersion: string }).globalRulesVersion;
}

export function checkGlobalRuleVersionGuard(options: VersionGuardOptions): VersionGuardResult {
  const globalPath = options.globalPath ?? "architecture.global.acl";
  const versionPath = options.versionPath ?? "architecture.version.json";

  const baseExists = tryGit(options.repoRoot, ["rev-parse", "--verify", options.baseRef]).status === 0;
  if (!baseExists) {
    return {
      ok: true,
      changedFiles: [],
      globalChanged: false,
      versionChanged: false,
      message: `Base ref '${options.baseRef}' does not exist; skipping hardened-rule version guard.`
    };
  }

  const changedFilesOutput = git(options.repoRoot, ["diff", "--name-only", `${options.baseRef}...HEAD`]);
  const changedFiles = changedFilesOutput ? changedFilesOutput.split(/\r?\n/).filter(Boolean) : [];
  const globalChanged = changedFiles.includes(globalPath);
  const versionChanged = changedFiles.includes(versionPath);

  if (!globalChanged) {
    return {
      ok: true,
      changedFiles,
      globalChanged,
      versionChanged,
      message: "No hardened global rule changes detected."
    };
  }

  if (!versionChanged) {
    return {
      ok: false,
      changedFiles,
      globalChanged,
      versionChanged,
      message: `Detected changes to '${globalPath}' without a matching change to '${versionPath}'.`
    };
  }

  const currentVersionContent = showFileAtRef(options.repoRoot, "HEAD", versionPath);
  if (!currentVersionContent) {
    return {
      ok: false,
      changedFiles,
      globalChanged,
      versionChanged,
      message: `Unable to read '${versionPath}' from HEAD.`
    };
  }

  const currentVersion = readVersionValue(currentVersionContent, `${versionPath} at HEAD`);
  const previousVersionContent = showFileAtRef(options.repoRoot, options.baseRef, versionPath);
  const previousVersion = previousVersionContent
    ? readVersionValue(previousVersionContent, `${versionPath} at ${options.baseRef}`)
    : undefined;

  if (previousVersion !== undefined && previousVersion === currentVersion) {
    return {
      ok: false,
      changedFiles,
      globalChanged,
      versionChanged,
      currentVersion,
      previousVersion,
      message: `Detected changes to '${globalPath}' but 'globalRulesVersion' did not change (${currentVersion}).`
    };
  }

  return {
    ok: true,
    changedFiles,
    globalChanged,
    versionChanged,
    currentVersion,
    previousVersion,
    message:
      previousVersion === undefined
        ? `Detected first versioned hardened rules at ${currentVersion}.`
        : `Detected hardened-rule version bump ${previousVersion} -> ${currentVersion}.`
  };
}
