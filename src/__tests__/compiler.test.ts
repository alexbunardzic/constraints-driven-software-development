import path from "node:path";
import { describe, expect, test } from "vitest";
import { parseAclFile } from "../acl/parser.js";
import { compileConstraints } from "../compiler/constraint-compiler.js";

const fixtureRoot = path.resolve(process.cwd(), "src/__tests__/fixtures/sample-app");

describe("constraint compiler", () => {
  test("detects dependency, communication, and state violations", async () => {
    const acl = parseAclFile(path.join(fixtureRoot, "architecture.acl"));
    expect(acl.errors).toEqual([]);

    const result = await compileConstraints(fixtureRoot, acl.model, {
      dbQueriesPerRequest: 4,
      executionTimeByScope: { usecase: 250 }
    });

    expect(result.violations.length).toBeGreaterThan(0);
    expect(result.violations.some((v) => v.type === "missing_port")).toBe(false);
    expect(result.violations.some((v) => v.type === "adapter_contract_violation")).toBe(true);
    expect(result.violations.some((v) => v.type === "dependency_violation")).toBe(true);
    expect(result.violations.some((v) => v.type === "forbidden_capability")).toBe(true);
    expect(result.violations.some((v) => v.type === "missing_event")).toBe(true);
    expect(result.violations.some((v) => v.type === "illegal_mutation")).toBe(true);
    expect(result.violations.some((v) => v.type === "resource_limit_exceeded")).toBe(true);
    expect(result.violations.some((v) => v.type === "time_limit_exceeded")).toBe(true);
  });

  test("generates architecture test source", async () => {
    const acl = parseAclFile(path.join(fixtureRoot, "architecture.acl"));
    const result = await compileConstraints(fixtureRoot, acl.model);
    expect(result.generatedTestSource).toContain('describe("Architecture constraints"');
    expect(result.generatedTestSource).toContain("has no dependencies");
    expect(result.generatedTestSource).toContain("implements scheduling.port.ts");
    expect(result.generatedTestSource).toContain("domain cannot use network");
  });
});
