import type { Violation } from "../compiler/types.js";

export interface DriftDiagnosis {
  category: Violation["category"];
  score: number;
  violations: Violation[];
}

export interface RepairTask {
  id: string;
  task: string;
  target?: string;
  file?: string;
  event?: string;
  reason: string;
  violatedRule: string;
  riskImpact: number;
  complexity: number;
  centrality: number;
  priority: number;
}
