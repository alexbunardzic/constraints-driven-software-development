export type LayerName = string;

export interface LayerDecl {
  kind: "layer";
  layer: LayerName;
}

export interface ComponentDecl {
  kind: "component";
  pattern: string;
  layer: LayerName;
}

export interface EventDecl {
  kind: "event";
  pattern: string;
}

export interface DependencyAllowRule {
  kind: "dependency_allow";
  from: LayerName;
  to: LayerName;
}

export interface DependencyForbidRule {
  kind: "dependency_forbid";
  from: LayerName;
  to: LayerName;
}

export interface DependencyNoneRule {
  kind: "dependency_none";
  layer: LayerName;
}

export interface PublishEventRule {
  kind: "publish_event";
  scope: string;
  event: string;
}

export interface EventsModeRule {
  kind: "events_mode";
  mode: "async" | "sync";
}

export interface MutateOnlyRule {
  kind: "mutate_only";
  layer: LayerName;
}

export interface MutateForbidRule {
  kind: "mutate_forbid";
  layer: LayerName;
}

export interface ResourceLimitRule {
  kind: "resource_limit";
  resource: string;
  scope: string;
  max: number;
}

export interface TimeLimitRule {
  kind: "time_limit";
  scope: string;
  durationMs: number;
}

export type AclStatement =
  | LayerDecl
  | ComponentDecl
  | EventDecl
  | DependencyAllowRule
  | DependencyForbidRule
  | DependencyNoneRule
  | PublishEventRule
  | EventsModeRule
  | MutateOnlyRule
  | MutateForbidRule
  | ResourceLimitRule
  | TimeLimitRule;

export interface AclModel {
  sourcePath?: string;
  statements: AclStatement[];
}

export interface ParseError {
  line: number;
  text: string;
  message: string;
}

export interface ParseResult {
  model: AclModel;
  errors: ParseError[];
}
