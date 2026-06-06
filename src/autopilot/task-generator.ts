import type { Violation } from "../compiler/types.js";
import type { RepairTask } from "./types.js";

function taskFromViolation(v: Violation): Omit<RepairTask, "id"> {
  let task = "repair_architecture_violation";
  let event: string | undefined;

  if (v.type === "missing_event") {
    task = "add_event_publish";
    event = "DomainEvent";
  }
  if (v.type === "dependency_violation") task = "remove_forbidden_dependency";
  if (v.type === "illegal_merge_resolution") task = "repair_merge_resolution";
  if (v.type === "illegal_mutation") task = "move_state_mutation";
  if (v.type === "event_mode_violation") task = "make_event_dispatch_async";

  const riskImpact =
    v.category === "communication"
      ? 80
      : v.category === "change"
        ? 85
        : v.category === "dependencies"
          ? 70
          : 60;
  const complexity = v.file?.split("/").length ?? 2;
  const centrality = v.file?.includes("usecases") ? 8 : 5;
  const priority = Math.round((riskImpact * centrality) / Math.max(1, complexity));

  return {
    task,
    target: v.component,
    file: v.file,
    event,
    reason: v.message,
    violatedRule: v.rule,
    riskImpact,
    complexity,
    centrality,
    priority
  };
}

export function generateRepairTasks(violations: Violation[], maxCorrections = 3): RepairTask[] {
  return violations
    .map(taskFromViolation)
    .sort((a, b) => b.priority - a.priority)
    .slice(0, maxCorrections)
    .map((task, idx) => ({
      ...task,
      id: `task-${idx + 1}`
    }));
}
