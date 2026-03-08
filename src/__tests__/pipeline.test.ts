import path from "node:path";
import { describe, expect, test } from "vitest";
import { runFullPipeline } from "../cli/pipeline.js";

describe("full pipeline", () => {
  test("runs parse -> compile -> radar -> tasks", async () => {
    const root = path.resolve(process.cwd(), "src/__tests__/fixtures/sample-app");
    const aclPath = path.join(root, "architecture.acl");

    const result = await runFullPipeline({
      projectRoot: root,
      aclPath,
      dryRun: true
    });

    expect(result.compile.violations.length).toBeGreaterThan(0);
    expect(result.radar.scores.communication).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(result.tasks)).toBe(true);
  });
});
