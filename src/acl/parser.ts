import { readFileSync } from "node:fs";
import type { AclStatement, ParseError, ParseResult } from "./types.js";

const NAME_PATTERN = String.raw`[a-z0-9_.*\/-]+`;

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

  m = src.match(new RegExp(`^layer (${NAME_PATTERN})$`));
  if (m) return { kind: "layer", layer: m[1] };

  m = src.match(new RegExp(`^component (${NAME_PATTERN}) in (${NAME_PATTERN})$`));
  if (m) return { kind: "component", pattern: m[1], layer: m[2] };

  m = src.match(new RegExp(`^event (${NAME_PATTERN})$`));
  if (m) return { kind: "event", pattern: m[1] };

  m = src.match(new RegExp(`^port (${NAME_PATTERN}) in (${NAME_PATTERN})$`));
  if (m) return { kind: "port", pattern: m[1], layer: m[2] };

  m = src.match(new RegExp(`^adapter (${NAME_PATTERN}) in (${NAME_PATTERN}) implements (${NAME_PATTERN})$`));
  if (m) return { kind: "adapter", pattern: m[1], layer: m[2], portPattern: m[3] };

  m = src.match(new RegExp(`^(${NAME_PATTERN}) may depend on (${NAME_PATTERN})$`));
  if (m) return { kind: "dependency_allow", from: m[1], to: m[2] };

  m = src.match(new RegExp(`^(${NAME_PATTERN}) depend on (${NAME_PATTERN})$`));
  if (m) return { kind: "dependency_allow", from: m[1], to: m[2] };

  m = src.match(new RegExp(`^(${NAME_PATTERN}) cannot depend on (${NAME_PATTERN})$`));
  if (m) return { kind: "dependency_forbid", from: m[1], to: m[2] };

  m = src.match(new RegExp(`^(${NAME_PATTERN}) has no dependencies$`));
  if (m) return { kind: "dependency_none", layer: m[1] };

  m = src.match(/^(.+?) must publish (.+)$/);
  if (m) return { kind: "publish_event", scope: m[1], event: m[2] };

  m = src.match(new RegExp(`^all (${NAME_PATTERN}) publish ([a-z0-9_.*\\s-]+)$`));
  if (m) return { kind: "publish_event", scope: `all ${m[1]}`, event: m[2] };

  m = src.match(/^events must be (async|sync)$/);
  if (m) return { kind: "events_mode", mode: m[1] as "async" | "sync" };

  m = src.match(/^domain events are asynchronous$/);
  if (m) return { kind: "events_mode", mode: "async" };

  m = src.match(new RegExp(`^only (${NAME_PATTERN}) may mutate state$`));
  if (m) return { kind: "mutate_only", layer: m[1] };

  m = src.match(new RegExp(`^only (${NAME_PATTERN}) mutate state$`));
  if (m) return { kind: "mutate_only", layer: m[1] };

  m = src.match(new RegExp(`^(${NAME_PATTERN}) cannot mutate state$`));
  if (m) return { kind: "mutate_forbid", layer: m[1] };

  m = src.match(new RegExp(`^(${NAME_PATTERN}) cannot use (network)$`));
  if (m) {
    return {
      kind: "capability_forbid",
      layer: m[1],
      capability: m[2] as "network"
    };
  }

  m = src.match(new RegExp(`^(${NAME_PATTERN}) cannot access (network)$`));
  if (m) {
    return {
      kind: "capability_forbid",
      layer: m[1],
      capability: m[2] as "network"
    };
  }

  m = src.match(new RegExp(`^merge conflicts against (${NAME_PATTERN}) must preserve target branch changes$`));
  if (m) {
    return {
      kind: "merge_conflict_preserve",
      targetBranch: m[1]
    };
  }

  m = src.match(new RegExp(`^merge conflicts against (${NAME_PATTERN}) cannot discard target branch changes$`));
  if (m) {
    return {
      kind: "merge_conflict_preserve",
      targetBranch: m[1]
    };
  }

  m = src.match(new RegExp(`^max (${NAME_PATTERN}) per (${NAME_PATTERN}) = (\\d+)$`));
  if (m) {
    return {
      kind: "resource_limit",
      resource: m[1],
      scope: m[2],
      max: Number(m[3])
    };
  }

  m = src.match(new RegExp(`^max execution_time per (${NAME_PATTERN}) = ([a-z0-9]+(?:ms|s))$`));
  if (m) {
    const durationMs = parseDurationMs(m[2]);
    if (durationMs !== null) return { kind: "time_limit", scope: m[1], durationMs };
  }

  m = src.match(new RegExp(`^max execution time per (${NAME_PATTERN}) = ([a-z0-9]+(?:ms|s))$`));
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
