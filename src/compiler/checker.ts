import path from "node:path";
import { minimatch } from "minimatch";
import type { AclModel, AclStatement } from "../acl/types.js";
import type { CodeModel, RuntimeMetrics, Violation } from "./types.js";

function importedLayer(imp: string): string | null {
  const cleaned = imp.replace(/^\.[/\\]/, "");
  const segment = cleaned.split(/[\/]/)[0];
  return segment || null;
}

function componentsByLayer(model: CodeModel, layer: string) {
  return model.components.filter((c) => c.layer === layer);
}

function matchesPathPattern(filePath: string, pattern: string): boolean {
  const normalized = filePath.replaceAll("\\", "/");
  const basename = path.posix.basename(normalized);
  return (
    minimatch(normalized, pattern) ||
    minimatch(normalized, `**/${pattern}`) ||
    minimatch(basename, pattern)
  );
}

function scopeToLayer(scope: string): string {
  const cleaned = scope.replace(/^all\s+/, "").trim();
  if (cleaned.endsWith("s")) return cleaned;
  if (cleaned === "usecase") return "usecases";
  return cleaned;
}

function stringifyRule(stmt: AclStatement): string {
  switch (stmt.kind) {
    case "dependency_allow":
      return `${stmt.from} may depend on ${stmt.to}`;
    case "dependency_forbid":
      return `${stmt.from} cannot depend on ${stmt.to}`;
    case "dependency_none":
      return `${stmt.layer} has no dependencies`;
    case "publish_event":
      return `${stmt.scope} must publish ${stmt.event}`;
    case "events_mode":
      return `events must be ${stmt.mode}`;
    case "mutate_only":
      return `only ${stmt.layer} may mutate state`;
    case "mutate_forbid":
      return `${stmt.layer} cannot mutate state`;
    case "resource_limit":
      return `max ${stmt.resource} per ${stmt.scope} = ${stmt.max}`;
    case "time_limit":
      return `max execution_time per ${stmt.scope} = ${stmt.durationMs}ms`;
    case "layer":
      return `layer ${stmt.layer}`;
    case "component":
      return `component ${stmt.pattern} in ${stmt.layer}`;
    case "event":
      return `event ${stmt.pattern}`;
    case "port":
      return `port ${stmt.pattern} in ${stmt.layer}`;
    case "adapter":
      return `adapter ${stmt.pattern} in ${stmt.layer} implements ${stmt.portPattern}`;
    case "capability_forbid":
      return `${stmt.layer} cannot use ${stmt.capability}`;
    case "merge_conflict_preserve":
      return `merge conflicts against ${stmt.targetBranch} must preserve target branch changes`;
  }
}

function structuralViolations(acl: AclModel, model: CodeModel): Violation[] {
  const violations: Violation[] = [];
  const ports = acl.statements.filter((s) => s.kind === "port");
  const adapters = acl.statements.filter((s) => s.kind === "adapter");

  for (const rule of ports) {
    const matches = componentsByLayer(model, rule.layer).filter((c) => matchesPathPattern(c.path, rule.pattern));
    if (matches.length === 0) {
      violations.push({
        type: "missing_port",
        category: "dependencies",
        rule: stringifyRule(rule),
        message: `No port matching '${rule.pattern}' was found in layer '${rule.layer}'`,
        metadata: { layer: rule.layer, pattern: rule.pattern }
      });
    }
  }

  for (const rule of adapters) {
    const adapterComponents = componentsByLayer(model, rule.layer).filter((c) =>
      matchesPathPattern(c.path, rule.pattern)
    );
    const portComponents = model.components.filter((c) => matchesPathPattern(c.path, rule.portPattern));

    if (adapterComponents.length === 0) {
      violations.push({
        type: "adapter_contract_violation",
        category: "dependencies",
        rule: stringifyRule(rule),
        message: `No adapter matching '${rule.pattern}' was found in layer '${rule.layer}'`,
        metadata: { layer: rule.layer, pattern: rule.pattern, portPattern: rule.portPattern }
      });
      continue;
    }

    if (portComponents.length === 0) {
      violations.push({
        type: "adapter_contract_violation",
        category: "dependencies",
        rule: stringifyRule(rule),
        message: `Adapter rule '${rule.pattern}' references missing port '${rule.portPattern}'`,
        metadata: { layer: rule.layer, pattern: rule.pattern, portPattern: rule.portPattern }
      });
      continue;
    }

    const requiredExports = [...new Set(portComponents.flatMap((c) => c.exports))];

    for (const adapter of adapterComponents) {
      const missingExports = requiredExports.filter((name) => !adapter.exports.includes(name));
      if (missingExports.length > 0) {
        violations.push({
          type: "adapter_contract_violation",
          category: "dependencies",
          rule: stringifyRule(rule),
          message: `${adapter.path} does not implement port '${rule.portPattern}' exports: ${missingExports.join(", ")}`,
          file: adapter.path,
          component: adapter.id,
          metadata: { missingExports, adapterExports: adapter.exports, requiredExports }
        });
      }
    }
  }

  return violations;
}

function dependencyViolations(acl: AclModel, model: CodeModel): Violation[] {
  const violations: Violation[] = [];
  const allows = acl.statements.filter((s) => s.kind === "dependency_allow");
  const forbids = acl.statements.filter((s) => s.kind === "dependency_forbid");
  const none = acl.statements.filter((s) => s.kind === "dependency_none");

  for (const c of model.components) {
    const noDeps = none.find((r) => r.layer === c.layer);
    if (noDeps && c.imports.length > 0) {
      violations.push({
        type: "dependency_violation",
        category: "dependencies",
        rule: stringifyRule(noDeps),
        message: `${c.path} has an import but layer '${c.layer}' must have no dependencies`,
        file: c.path,
        component: c.id
      });
      continue;
    }

    for (const imp of c.imports) {
      const layer = importedLayer(imp);
      if (!layer) continue;

      const denied = forbids.find((r) => r.from === c.layer && r.to === layer);
      if (denied) {
        violations.push({
          type: "dependency_violation",
          category: "dependencies",
          rule: stringifyRule(denied),
          message: `${c.path} imports forbidden layer '${layer}'`,
          file: c.path,
          component: c.id,
          metadata: { from: c.layer, to: layer }
        });
        continue;
      }

      const layerAllows = allows.filter((r) => r.from === c.layer);
      if (layerAllows.length > 0 && !layerAllows.some((r) => r.to === layer)) {
        violations.push({
          type: "dependency_violation",
          category: "dependencies",
          rule: `${c.layer} imports are restricted by ACL`,
          message: `${c.path} imports '${layer}' which is not an allowed dependency`,
          file: c.path,
          component: c.id,
          metadata: { from: c.layer, to: layer }
        });
      }
    }
  }

  return violations;
}

function communicationViolations(acl: AclModel, model: CodeModel): Violation[] {
  const violations: Violation[] = [];

  const publishRules = acl.statements.filter((s) => s.kind === "publish_event");
  for (const rule of publishRules) {
    const layer = scopeToLayer(rule.scope);
    const scoped = componentsByLayer(model, layer);
    for (const c of scoped) {
      if (!c.publishesEvent) {
        violations.push({
          type: "missing_event",
          category: "communication",
          rule: stringifyRule(rule),
          message: `${c.path} does not publish an event`,
          file: c.path,
          component: c.id
        });
      }
    }
  }

  const modeRule = acl.statements.find((s) => s.kind === "events_mode");
  if (modeRule?.mode === "async") {
    for (const c of model.components) {
      if (c.publishesEvent && !c.asyncEventDispatch) {
        violations.push({
          type: "event_mode_violation",
          category: "communication",
          rule: stringifyRule(modeRule),
          message: `${c.path} publishes events without async dispatch`,
          file: c.path,
          component: c.id
        });
      }
    }
  }

  return violations;
}

function stateViolations(acl: AclModel, model: CodeModel): Violation[] {
  const violations: Violation[] = [];
  const only = acl.statements.find((s) => s.kind === "mutate_only");
  const forbids = acl.statements.filter((s) => s.kind === "mutate_forbid");

  for (const c of model.components) {
    const mutates = c.mutatesState;
    if (!mutates) continue;

    if (only && c.layer !== only.layer) {
      violations.push({
        type: "illegal_mutation",
        category: "state",
        rule: stringifyRule(only),
        message: `${c.path} mutates state outside allowed layer '${only.layer}'`,
        file: c.path,
        component: c.id
      });
    }

    const forbidden = forbids.find((f) => f.layer === c.layer);
    if (forbidden) {
      violations.push({
        type: "illegal_mutation",
        category: "state",
        rule: stringifyRule(forbidden),
        message: `${c.path} mutates state but '${c.layer}' is forbidden`,
        file: c.path,
        component: c.id
      });
    }
  }

  return violations;
}

function operationalViolations(
  acl: AclModel,
  model: CodeModel,
  runtimeMetrics?: RuntimeMetrics
): Violation[] {
  const violations: Violation[] = [];
  const hasTimeRules = acl.statements.some((s) => s.kind === "time_limit");

  if (hasTimeRules) {
    for (const c of model.components) {
      if (c.hasBlockingOps) {
        violations.push({
          type: "time_limit_exceeded",
          category: "temporal",
          rule: "blocking operations are discouraged",
          message: `${c.path} appears to use blocking operations`,
          file: c.path,
          component: c.id
        });
      }
    }
  }

  const res = acl.statements.filter((s) => s.kind === "resource_limit");
  for (const r of res) {
    if (r.resource === "db_queries" && runtimeMetrics?.dbQueriesPerRequest !== undefined) {
      if (runtimeMetrics.dbQueriesPerRequest > r.max) {
        violations.push({
          type: "resource_limit_exceeded",
          category: "resource",
          rule: stringifyRule(r),
          message: `db_queries per request ${runtimeMetrics.dbQueriesPerRequest} > ${r.max}`,
          metadata: { observed: runtimeMetrics.dbQueriesPerRequest, max: r.max }
        });
      }
    }
  }

  const time = acl.statements.filter((s) => s.kind === "time_limit");
  for (const t of time) {
    const observed = runtimeMetrics?.executionTimeByScope?.[t.scope];
    if (observed !== undefined && observed > t.durationMs) {
      violations.push({
        type: "time_limit_exceeded",
        category: "temporal",
        rule: stringifyRule(t),
        message: `${t.scope} execution time ${observed}ms > ${t.durationMs}ms`,
        metadata: { observed, max: t.durationMs }
      });
    }
  }

  return violations;
}

function capabilityViolations(acl: AclModel, model: CodeModel): Violation[] {
  const violations: Violation[] = [];
  const forbids = acl.statements.filter((s) => s.kind === "capability_forbid");

  for (const rule of forbids) {
    if (rule.capability !== "network") continue;

    for (const component of componentsByLayer(model, rule.layer)) {
      if (!component.usesNetwork) continue;

      violations.push({
        type: "forbidden_capability",
        category: "dependencies",
        rule: stringifyRule(rule),
        message: `${component.path} uses network APIs or libraries: ${component.networkUsages.join(", ")}`,
        file: component.path,
        component: component.id,
        metadata: { capability: rule.capability, usages: component.networkUsages }
      });
    }
  }

  return violations;
}

export function checkConstraints(acl: AclModel, model: CodeModel, runtimeMetrics?: RuntimeMetrics): Violation[] {
  return [
    ...structuralViolations(acl, model),
    ...dependencyViolations(acl, model),
    ...capabilityViolations(acl, model),
    ...communicationViolations(acl, model),
    ...stateViolations(acl, model),
    ...operationalViolations(acl, model, runtimeMetrics)
  ];
}
