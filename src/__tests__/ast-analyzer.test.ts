import { describe, expect, test } from "vitest";
import { analyzeSource } from "../analysis/ts-ast.js";

describe("TypeScript AST analyzer", () => {
  test("extracts imports and event dispatch facts", () => {
    const code = `
      import { publish } from "./events";
      export async function run() {
        await publish("OrderPaid", { id: "1" });
      }
    `;

    const facts = analyzeSource(code, "sample.ts");
    expect(facts.imports).toEqual(["./events"]);
    expect(facts.publishesEvent).toBe(true);
    expect(facts.asyncEventDispatch).toBe(true);
  });

  test("does not treat local variable assignment as state mutation", () => {
    const code = `
      export function controllerAction() {
        const localState = "updated";
        return localState;
      }
    `;

    const facts = analyzeSource(code, "controller.ts");
    expect(facts.mutatesState).toBe(false);
  });

  test("detects property mutation and blocking calls", () => {
    const code = `
      import { readFileSync } from "node:fs";
      export class Order {
        status = "PENDING";
        markPaid() {
          this.status = "PAID";
          readFileSync("/tmp/x");
        }
      }
    `;

    const facts = analyzeSource(code, "order.ts");
    expect(facts.mutatesState).toBe(true);
    expect(facts.hasBlockingOps).toBe(true);
  });
});
