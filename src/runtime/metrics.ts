import { readFileSync } from "node:fs";
import path from "node:path";
import type { RuntimeMetrics } from "../compiler/types.js";

export function loadRuntimeMetrics(projectRoot: string): RuntimeMetrics | undefined {
  const file = path.join(projectRoot, "reports", "runtime-metrics.json");
  try {
    return JSON.parse(readFileSync(file, "utf8")) as RuntimeMetrics;
  } catch {
    return undefined;
  }
}
