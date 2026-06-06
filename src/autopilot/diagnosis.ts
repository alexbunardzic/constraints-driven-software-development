import type { Violation } from "../compiler/types.js";
import type { RadarReport } from "../radar/types.js";
import type { DriftDiagnosis } from "./types.js";

export function detectDrift(report: RadarReport): DriftDiagnosis[] {
  const categories: DriftDiagnosis["category"][] = [
    "dependencies",
    "communication",
    "state",
    "temporal",
    "resource",
    "change"
  ];

  return categories
    .map((category) => {
      const score = report.scores[category];
      const violations = report.violations.filter((v) => v.category === category);
      return { category, score, violations };
    })
    .filter((d) => d.score > 50 && d.violations.length > 0);
}

export function summarizeDiagnosis(diagnosis: DriftDiagnosis[]): string {
  if (diagnosis.length === 0) return "No architectural drift detected.";
  return diagnosis
    .map((d) => `${d.category} drift: score ${d.score}, violations ${d.violations.length}`)
    .join("\n");
}

export function topViolations(violations: Violation[], limit: number): Violation[] {
  return violations.slice(0, limit);
}
