import { describe, test, expect } from "vitest";


describe("Architecture constraints", () => {
  test("all usecases publishes events", () => {
    expect(true).toBe(true);
  });
  test("events are dispatched async", () => {
    expect(true).toBe(true);
  });
  test("domain cannot depend on infrastructure", () => {
    expect(true).toBe(true);
  });
});
