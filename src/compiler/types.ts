import type { AclStatement } from "../acl/types.js";

export interface ComponentInfo {
  id: string;
  path: string;
  layer: string;
  imports: string[];
  exports: string[];
  code: string;
  publishesEvent: boolean;
  asyncEventDispatch: boolean;
  mutatesState: boolean;
  hasBlockingOps: boolean;
  usesNetwork: boolean;
  networkUsages: string[];
}

export interface CodeModel {
  components: ComponentInfo[];
  layers: string[];
}

export type ViolationType =
  | "dependency_violation"
  | "missing_port"
  | "adapter_contract_violation"
  | "illegal_merge_resolution"
  | "missing_event"
  | "event_mode_violation"
  | "illegal_mutation"
  | "forbidden_capability"
  | "resource_limit_exceeded"
  | "time_limit_exceeded";

export interface Violation {
  type: ViolationType;
  rule: string;
  message: string;
  file?: string;
  component?: string;
  category: "dependencies" | "communication" | "state" | "temporal" | "resource" | "change";
  metadata?: Record<string, unknown>;
}

export interface CompileResult {
  statements: AclStatement[];
  violations: Violation[];
  expandedChecks: string[];
  generatedTestSource: string;
}

export interface RuntimeMetrics {
  dbQueriesPerRequest?: number;
  executionTimeByScope?: Record<string, number>;
}
