import { readFileSync } from "node:fs";
import type { AclStatement, ParseError, ParseResult } from "./types.js";

function normalize(line: string): string {
  return line
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\u2264/g, "<=")
    .replace(/\s*=\s*/g, " = ")
    .toLowerCase();
}

function parseDurationMs(raw: string): number | null {
  const m = raw.trim().match(/^(\d+)(ms|s)$/i);
  if (!m) return null;
  const n = Number(m[1]);
  return m[2].toLowerCase() === "s" ? n * 1000 : n;
}

function parseLine(line: string): AclStatement | null {
  const src = normalize(line);
  if (!src || src.startsWith("#")) return null;

  let m: RegExpMatchArray | null;

  m = src.match(/^layer ([a-z0-9_.*-]+)$/);
  if (m) return { kind: "layer", layer: m[1] };

  m = src.match(/^component ([a-z0-9_.*-]+) in ([a-z0-9_.*-]+)$/);
  if (m) return { kind: "component", pattern: m[1], layer: m[2] };

  m = src.match(/^event ([a-z0-9_.*-]+)$/);
  if (m) return { kind: "event", pattern: m[1] };

  m = src.match(/^([a-z0-9_.*-]+) may depend on ([a-z0-9_.*-]+)$/);
  if (m) return { kind: "dependency_allow", from: m[1], to: m[2] };

  m = src.match(/^([a-z0-9_.*-]+) depend on ([a-z0-9_.*-]+)$/);
  if (m) return { kind: "dependency_allow", from: m[1], to: m[2] };

  m = src.match(/^([a-z0-9_.*-]+) cannot depend on ([a-z0-9_.*-]+)$/);
  if (m) return { kind: "dependency_forbid", from: m[1], to: m[2] };

  m = src.match(/^([a-z0-9_.*-]+) has no dependencies$/);
  if (m) return { kind: "dependency_none", layer: m[1] };

  m = src.match(/^(.+?) must publish (.+)$/);
  if (m) return { kind: "publish_event", scope: m[1], event: m[2] };

  m = src.match(/^all ([a-z0-9_.*-]+) publish ([a-z0-9_.*\s-]+)$/);
  if (m) return { kind: "publish_event", scope: `all ${m[1]}`, event: m[2] };

  m = src.match(/^events must be (async|sync)$/);
  if (m) return { kind: "events_mode", mode: m[1] as "async" | "sync" };

  m = src.match(/^domain events are asynchronous$/);
  if (m) return { kind: "events_mode", mode: "async" };

  m = src.match(/^only ([a-z0-9_.*-]+) may mutate state$/);
  if (m) return { kind: "mutate_only", layer: m[1] };

  m = src.match(/^only ([a-z0-9_.*-]+) mutate state$/);
  if (m) return { kind: "mutate_only", layer: m[1] };

  m = src.match(/^([a-z0-9_.*-]+) cannot mutate state$/);
  if (m) return { kind: "mutate_forbid", layer: m[1] };

  m = src.match(/^max ([a-z0-9_.*-]+) per ([a-z0-9_.*-]+) = (\d+)$/);
  if (m) {
    return {
      kind: "resource_limit",
      resource: m[1],
      scope: m[2],
      max: Number(m[3])
    };
  }

  m = src.match(/^max execution_time per ([a-z0-9_.*-]+) = ([a-z0-9]+(?:ms|s))$/);
  if (m) {
    const durationMs = parseDurationMs(m[2]);
    if (durationMs !== null) return { kind: "time_limit", scope: m[1], durationMs };
  }

  m = src.match(/^max execution time per ([a-z0-9_.*-]+) = ([a-z0-9]+(?:ms|s))$/);
  if (m) {
    const durationMs = parseDurationMs(m[2]);
    if (durationMs !== null) return { kind: "time_limit", scope: m[1], durationMs };
  }

  return null;
}

export function parseAcl(content: string, sourcePath?: string): ParseResult {
  const errors: ParseError[] = [];
  const statements: AclStatement[] = [];

  content.split(/\r?\n/).forEach((line, idx) => {
    const n = normalize(line);
    if (!n || n.startsWith("#")) return;
    const stmt = parseLine(line);
    if (!stmt) {
      errors.push({ line: idx + 1, text: line, message: "Unrecognized ACL statement" });
      return;
    }
    statements.push(stmt);
  });

  return {
    model: { sourcePath, statements },
    errors
  };
}

export function parseAclFile(path: string): ParseResult {
  const content = readFileSync(path, "utf8");
  return parseAcl(content, path);
}
