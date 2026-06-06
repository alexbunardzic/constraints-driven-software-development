import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { RepairTask } from "../autopilot/types.js";

export interface RepairAgentOptions {
  projectRoot: string;
  maxFilesPerCycle: number;
  dryRun?: boolean;
}

export function createRepairPrompt(task: RepairTask): string {
  return [
    "Architecture constraint violated:",
    task.violatedRule,
    "",
    "Violation:",
    task.reason,
    "",
    "Task:",
    `Perform ${task.task} on ${task.target ?? task.file ?? "the target component"}.`,
    task.event ? `Emit event ${task.event}.` : "",
    "",
    "Constraints:",
    "- events must be asynchronous",
    "- controllers cannot mutate state",
    "- preserve functional behavior"
  ]
    .filter(Boolean)
    .join("\n");
}

export function runRepairAgent(tasks: RepairTask[], options: RepairAgentOptions): string[] {
  const outputs: string[] = [];
  const outDir = path.join(options.projectRoot, "reports");
  mkdirSync(outDir, { recursive: true });

  for (const file of readdirSync(outDir)) {
    if (/^task-\d+\.prompt\.md$/.test(file)) {
      rmSync(path.join(outDir, file), { force: true });
    }
  }

  for (const task of tasks.slice(0, options.maxFilesPerCycle)) {
    const prompt = createRepairPrompt(task);
    const outFile = path.join(outDir, `${task.id}.prompt.md`);
    writeFileSync(outFile, prompt, "utf8");
    outputs.push(outFile);
  }

  return outputs;
}
