import type { Violation } from "../compiler/types.js";
import type { RadarReport, RadarScores } from "./types.js";

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function scoreFromViolations(violations: Violation[]): RadarScores {
  const byCategory = {
    dependencies: violations.filter((v) => v.category === "dependencies").length,
    communication: violations.filter((v) => v.category === "communication").length,
    state: violations.filter((v) => v.category === "state").length,
    temporal: violations.filter((v) => v.category === "temporal").length,
    resource: violations.filter((v) => v.category === "resource").length
  };

  return {
    dependencies: clamp(byCategory.dependencies * 20),
    communication: clamp(byCategory.communication * 20),
    state: clamp(byCategory.state * 30),
    temporal: clamp(byCategory.temporal * 20),
    resource: clamp(byCategory.resource * 25)
  };
}

export function computeRadarReport(violations: Violation[]): RadarReport {
  const scores = scoreFromViolations(violations);
  const thresholds = { safeMax: 40, warningMax: 70 };

  const statusByAxis: RadarReport["statusByAxis"] = {
    dependencies: scores.dependencies > thresholds.warningMax ? "critical" : scores.dependencies > thresholds.safeMax ? "warning" : "safe",
    communication: scores.communication > thresholds.warningMax ? "critical" : scores.communication > thresholds.safeMax ? "warning" : "safe",
    state: scores.state > thresholds.warningMax ? "critical" : scores.state > thresholds.safeMax ? "warning" : "safe",
    temporal: scores.temporal > thresholds.warningMax ? "critical" : scores.temporal > thresholds.safeMax ? "warning" : "safe",
    resource: scores.resource > thresholds.warningMax ? "critical" : scores.resource > thresholds.safeMax ? "warning" : "safe"
  };

  return {
    scores,
    thresholds,
    statusByAxis,
    violations,
    generatedAt: new Date().toISOString()
  };
}

export function renderRadarConsole(report: RadarReport): string {
  const line = (label: string, value: number) => {
    const full = Math.round(value / 12.5);
    const bar = `${"█".repeat(full)}${"░".repeat(Math.max(0, 8 - full))}`;
    return `${label.padEnd(14)} ${bar} ${value}`;
  };

  return [
    "Architecture Radar",
    "------------------",
    line("Dependencies", report.scores.dependencies),
    line("Communication", report.scores.communication),
    line("State", report.scores.state),
    line("Temporal", report.scores.temporal),
    line("Resource", report.scores.resource)
  ].join("\n");
}
