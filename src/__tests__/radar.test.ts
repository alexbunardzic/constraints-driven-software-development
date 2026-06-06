import { describe, expect, test } from "vitest";
import { computeRadarReport, renderRadarConsole } from "../radar/engine.js";

describe("radar", () => {
  test("computes scores and statuses", () => {
    const report = computeRadarReport([
      {
        type: "dependency_violation",
        category: "dependencies",
        message: "x",
        rule: "r"
      },
      {
        type: "missing_event",
        category: "communication",
        message: "x",
        rule: "r"
      },
      {
        type: "illegal_mutation",
        category: "state",
        message: "x",
        rule: "r"
      },
      {
        type: "illegal_merge_resolution",
        category: "change",
        message: "x",
        rule: "r"
      }
    ]);

    expect(report.scores.dependencies).toBe(20);
    expect(report.scores.communication).toBe(20);
    expect(report.scores.state).toBe(30);
    expect(report.scores.change).toBe(35);
    expect(renderRadarConsole(report)).toContain("Architecture Radar");
    expect(renderRadarConsole(report)).toContain("Change");
  });
});
