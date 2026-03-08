import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseAclFile } from "../acl/parser.js";
import { compileConstraints, writeCompilerArtifacts } from "../compiler/constraint-compiler.js";
import { computeRadarReport, renderRadarConsole } from "../radar/engine.js";
import { detectDrift } from "../autopilot/diagnosis.js";
import { generateRepairTasks } from "../autopilot/task-generator.js";
import { runRepairAgent } from "../repair/agent.js";
import { loadRuntimeMetrics } from "../runtime/metrics.js";

export interface PipelineOptions {
  projectRoot: string;
  aclPath: string;
  dryRun?: boolean;
}

export async function runFullPipeline(opts: PipelineOptions) {
  const parseResult = parseAclFile(opts.aclPath);
  if (parseResult.errors.length > 0) {
    throw new Error(`ACL parse errors:\n${parseResult.errors.map((e) => `${e.line}: ${e.message} -> ${e.text}`).join("\n")}`);
  }

  const metrics = loadRuntimeMetrics(opts.projectRoot);
  const compile = await compileConstraints(opts.projectRoot, parseResult.model, metrics);
  writeCompilerArtifacts(opts.projectRoot, compile);

  const radar = computeRadarReport(compile.violations);
  const radarText = renderRadarConsole(radar);

  const reportsDir = path.join(opts.projectRoot, "reports");
  mkdirSync(reportsDir, { recursive: true });
  writeFileSync(path.join(reportsDir, "radar.json"), JSON.stringify(radar, null, 2), "utf8");

  const diagnosis = detectDrift(radar);
  const tasks = generateRepairTasks(
    diagnosis.flatMap((d) => d.violations),
    3
  );
  writeFileSync(path.join(reportsDir, "tasks.json"), JSON.stringify(tasks, null, 2), "utf8");

  const promptFiles = runRepairAgent(tasks, {
    projectRoot: opts.projectRoot,
    maxFilesPerCycle: 3,
    dryRun: opts.dryRun ?? true
  });

  return {
    parseResult,
    compile,
    radar,
    radarText,
    diagnosis,
    tasks,
    promptFiles
  };
}
