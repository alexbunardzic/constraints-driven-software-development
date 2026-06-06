import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { AclModel } from "../acl/types.js";
import { checkGitChangeConstraints } from "../change/git-checker.js";
import { buildCodeModel } from "./model-builder.js";
import { checkConstraints } from "./checker.js";
import { generateArchitectureTestSource } from "./test-generator.js";
import type { CompileResult, RuntimeMetrics } from "./types.js";

export async function compileConstraints(
  projectRoot: string,
  acl: AclModel,
  runtimeMetrics?: RuntimeMetrics
): Promise<CompileResult> {
  const model = await buildCodeModel(projectRoot, acl);
  const violations = [
    ...checkConstraints(acl, model, runtimeMetrics),
    ...checkGitChangeConstraints(projectRoot, acl)
  ];
  const generatedTestSource = generateArchitectureTestSource(acl);

  const expandedChecks = violations.map((v) => `${v.category}:${v.type}:${v.message}`);

  return {
    statements: acl.statements,
    violations,
    expandedChecks,
    generatedTestSource
  };
}

export function writeCompilerArtifacts(projectRoot: string, result: CompileResult): void {
  const generatedDir = path.join(projectRoot, "generated");
  const reportsDir = path.join(projectRoot, "reports");
  mkdirSync(generatedDir, { recursive: true });
  mkdirSync(reportsDir, { recursive: true });

  writeFileSync(path.join(generatedDir, "architecture.tests.ts"), result.generatedTestSource, "utf8");
  writeFileSync(path.join(reportsDir, "violations.json"), JSON.stringify(result.violations, null, 2), "utf8");
}
