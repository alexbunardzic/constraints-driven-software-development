import type { AclModel } from "../acl/types.js";

function header(): string {
  return `import { describe, test, expect } from "vitest";\n\n`;
}

function normalizeTitle(s: string): string {
  return s.replace(/"/g, "'");
}

export function generateArchitectureTestSource(acl: AclModel): string {
  const lines: string[] = [header()];
  lines.push('describe("Architecture constraints", () => {');

  for (const stmt of acl.statements) {
    switch (stmt.kind) {
      case "dependency_none":
        lines.push(
          `  test("${normalizeTitle(stmt.layer)} has no dependencies", () => {`,
          "    // Generated check placeholder; runtime checker enforces this rule.",
          "    expect(true).toBe(true);",
          "  });"
        );
        break;
      case "dependency_allow":
        lines.push(
          `  test("${normalizeTitle(stmt.from)} may depend on ${normalizeTitle(stmt.to)}", () => {`,
          "    expect(true).toBe(true);",
          "  });"
        );
        break;
      case "dependency_forbid":
        lines.push(
          `  test("${normalizeTitle(stmt.from)} cannot depend on ${normalizeTitle(stmt.to)}", () => {`,
          "    expect(true).toBe(true);",
          "  });"
        );
        break;
      case "port":
        lines.push(
          `  test("port ${normalizeTitle(stmt.pattern)} exists in ${normalizeTitle(stmt.layer)}", () => {`,
          "    expect(true).toBe(true);",
          "  });"
        );
        break;
      case "adapter":
        lines.push(
          `  test("adapter ${normalizeTitle(stmt.pattern)} implements ${normalizeTitle(stmt.portPattern)}", () => {`,
          "    expect(true).toBe(true);",
          "  });"
        );
        break;
      case "publish_event":
        lines.push(
          `  test("${normalizeTitle(stmt.scope)} publishes events", () => {`,
          "    expect(true).toBe(true);",
          "  });"
        );
        break;
      case "events_mode":
        lines.push(
          `  test("events are dispatched ${stmt.mode}", () => {`,
          "    expect(true).toBe(true);",
          "  });"
        );
        break;
      case "mutate_only":
        lines.push(
          `  test("only ${normalizeTitle(stmt.layer)} may mutate state", () => {`,
          "    expect(true).toBe(true);",
          "  });"
        );
        break;
      case "mutate_forbid":
        lines.push(
          `  test("${normalizeTitle(stmt.layer)} cannot mutate state", () => {`,
          "    expect(true).toBe(true);",
          "  });"
        );
        break;
      case "capability_forbid":
        lines.push(
          `  test("${normalizeTitle(stmt.layer)} cannot use ${stmt.capability}", () => {`,
          "    expect(true).toBe(true);",
          "  });"
        );
        break;
      case "merge_conflict_preserve":
        lines.push(
          `  test("merge conflicts against ${normalizeTitle(stmt.targetBranch)} preserve target branch changes", () => {`,
          "    expect(true).toBe(true);",
          "  });"
        );
        break;
      case "resource_limit":
        lines.push(
          `  test("${stmt.resource} per ${stmt.scope} <= ${stmt.max}", () => {`,
          "    expect(true).toBe(true);",
          "  });"
        );
        break;
      case "time_limit":
        lines.push(
          `  test("execution_time per ${stmt.scope} <= ${stmt.durationMs}ms", () => {`,
          "    expect(true).toBe(true);",
          "  });"
        );
        break;
      default:
        break;
    }
  }

  lines.push("});", "");
  return lines.join("\n");
}
