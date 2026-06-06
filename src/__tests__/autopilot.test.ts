import path from "node:path";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { generateRepairTasks } from "../autopilot/task-generator.js";
import { createRepairPrompt, runRepairAgent } from "../repair/agent.js";

describe("autopilot", () => {
  test("prioritizes and limits repair tasks", () => {
    const tasks = generateRepairTasks(
      [
        {
          type: "missing_event",
          category: "communication",
          message: "CreateOrderUseCase does not publish an event",
          rule: "all usecases must publish domain events",
          file: "usecases/create-order.usecase.ts"
        },
        {
          type: "dependency_violation",
          category: "dependencies",
          message: "domain imports infrastructure",
          rule: "domain cannot depend on infrastructure",
          file: "domain/order.entity.ts"
        }
      ],
      1
    );

    expect(tasks).toHaveLength(1);
    expect(tasks[0].task).toBe("add_event_publish");
  });

  test("creates repair prompts", () => {
    const prompt = createRepairPrompt({
      id: "task-1",
      task: "add_event_publish",
      target: "CreateOrderUseCase",
      reason: "CreateOrderUseCase does not publish an event",
      violatedRule: "all usecases must publish domain events",
      riskImpact: 80,
      complexity: 2,
      centrality: 8,
      priority: 320,
      event: "OrderCreated"
    });

    expect(prompt).toContain("Architecture constraint violated");
    expect(prompt).toContain("OrderCreated");
  });

  test("writes prompt files", () => {
    const root = process.cwd();
    const reportsDir = path.join(root, "reports");
    rmSync(reportsDir, { recursive: true, force: true });
    const files = runRepairAgent(
      [
        {
          id: "task-1",
          task: "add_event_publish",
          reason: "x",
          violatedRule: "y",
          riskImpact: 80,
          complexity: 2,
          centrality: 8,
          priority: 300
        }
      ],
      { projectRoot: root, maxFilesPerCycle: 3, dryRun: true }
    );

    expect(files).toHaveLength(1);
  });

  test("removes stale prompt files when no repair tasks remain", () => {
    const root = process.cwd();
    const reportsDir = path.join(root, "reports");
    rmSync(reportsDir, { recursive: true, force: true });
    mkdirSync(reportsDir, { recursive: true });
    writeFileSync(path.join(reportsDir, "task-9.prompt.md"), "stale", "utf8");

    const files = runRepairAgent([], {
      projectRoot: root,
      maxFilesPerCycle: 3,
      dryRun: true
    });

    expect(files).toHaveLength(0);
    expect(existsSync(path.join(reportsDir, "task-9.prompt.md"))).toBe(false);
  });
});
