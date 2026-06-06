import type { Violation } from "../compiler/types.js";

export interface RadarScores {
  dependencies: number;
  communication: number;
  state: number;
  temporal: number;
  resource: number;
  change: number;
}

export interface RadarReport {
  scores: RadarScores;
  thresholds: {
    safeMax: number;
    warningMax: number;
  };
  statusByAxis: Record<keyof RadarScores, "safe" | "warning" | "critical">;
  violations: Violation[];
  generatedAt: string;
}
