import { describe, expect, test } from "vitest";
import { parseAcl } from "../acl/parser.js";

const ALL_RULES = `
layer controllers
layer usecases
layer domain
layer infrastructure
component *.controller in controllers
component *.usecase in usecases
event *.event
controllers may depend on usecases
usecases depend on domain
domain cannot depend on infrastructure
domain has no dependencies
all usecases must publish domain events
events must be async
only usecases may mutate state
controllers cannot mutate state
max db_queries per request = 3
max execution_time per usecase = 200ms
`;

describe("parseAcl", () => {
  test("parses all 12 rule families and declarations", () => {
    const result = parseAcl(ALL_RULES);
    expect(result.errors).toEqual([]);
    expect(result.model.statements.length).toBe(17);
  });

  test("supports variant phrases from the design document", () => {
    const content = `
      domain events are asynchronous
      only usecases mutate state
      max execution time per usecase = 2s
    `;
    const result = parseAcl(content);
    expect(result.errors).toEqual([]);
    expect(result.model.statements.find((s) => s.kind === "events_mode")).toBeTruthy();
    const t = result.model.statements.find((s) => s.kind === "time_limit");
    expect(t && t.kind === "time_limit" ? t.durationMs : 0).toBe(2000);
  });

  test("returns useful errors", () => {
    const result = parseAcl("this is not acl");
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].line).toBe(1);
  });
});
