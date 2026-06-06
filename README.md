# Constraint-Driven Software Development

Executable architecture constraints for AI-assisted engineering.

This project operationalizes the ideas in `Constraint-Driven Software Development.md`:

- Architecture Constraint Language (ACL)
- Constraint Compiler (ACL -> generated tests + violations)
- Architecture Radar (six-axis risk scoring, including change governance)
- Architecture Autopilot (drift diagnosis -> repair tasks -> AI prompts)
- Demo scenario (`order.ts` + `checkout.ts`) showing missing-event drift and repair

## Why

Instead of only testing behavior, this system tests architectural invariants:

- dependency boundaries
- event communication policies
- state mutation boundaries
- temporal/runtime constraints
- resource limits

That turns architecture from documentation into executable constraints.

## Features

- 16-rule ACL grammar (plus syntax variants found in source material)
- static code model scanning for JS/TS imports and mutation/event patterns
- structural hexagonal checks for required ports and adapter-to-port contracts
- capability bans such as `domain cannot use network`
- change-architecture checks for merge-conflict resolution against protected branches
- stricter AST-based analyzer (TypeScript compiler API) to reduce regex false positives
- runtime metric checks (`db_queries`, execution-time per scope)
- generated architecture test file (`generated/architecture.tests.ts`)
- violations report (`reports/violations.json`)
- radar report (`reports/radar.json`)
- autopilot task generation (`reports/tasks.json`)
- repair prompt generation (`reports/task-*.prompt.md`)
- CLI command pipeline: `autopilot run`

## Install

```bash
npm install
```

## Quick Start

1. Create or edit [architecture.acl](/Constraint-Driven Software Deveopment/architecture.acl).
2. Run the full loop:

```bash
npm run run
```

Or run stages separately:

```bash
npm run policy:assemble
npm run parse
npm run scan
npm run radar
npm run generate-tests
```

Repository policy is now split into:

- `architecture.global.acl`
- `architecture.local.acl`
- `architecture.version.json`
- generated `architecture.acl`

## ACL Grammar

### Structure declarations

```acl
layer <name>
component <pattern> in <layer>
event <pattern>
port <pattern> in <layer>
adapter <pattern> in <layer> implements <port-pattern>
```

### Dependency constraints

```acl
<layer> may depend on <layer>
<layer> cannot depend on <layer>
<layer> has no dependencies
<layer> cannot use network
```

### Change constraints

```acl
merge conflicts against <branch> must preserve target branch changes
```

### Communication constraints

```acl
<operation_scope> must publish <event>
events must be <async|sync>
```

### State mutation constraints

```acl
only <layer> may mutate state
<layer> cannot mutate state
```

### Operational constraints

```acl
max <resource> per <operation_scope> = <number>
max execution_time per <operation_scope> = <duration>
```

## Complete ACL Example

```acl
# Layers
layer controllers
layer usecases
layer domain
layer infrastructure
layer ports
layer adapters

# Component mapping
component *.controller in controllers
component *.usecase in usecases
component *.entity in domain
component *.port.ts in ports
component *.adapter.ts in adapters

# Hexagonal structure
port *.port.ts in ports
adapter http.adapter.ts in adapters implements scheduling.port.ts

# Events
event *.event

# Dependency constraints
controllers may depend on usecases
usecases may depend on domain
domain has no dependencies
domain cannot use network
merge conflicts against main must preserve target branch changes

# Communication constraints
all usecases must publish domain events
events must be async

# State constraints
only usecases may mutate state
controllers cannot mutate state

# Operational constraints
max db_queries per request = 3
max execution_time per usecase = 200ms
```

## Demo Code (from design doc)

### Buggy checkout

```ts
import { Order } from "./order";

export async function checkout(orderId: string) {
  const order = new Order(orderId);
  order.markPaid();
  // BUG: forgot to publish domain event
  return order;
}
```

### Fixed checkout

```ts
import { Order } from "./order";
import { publish } from "./events";

export async function checkout(orderId: string) {
  const order = new Order(orderId);
  order.markPaid();
  await publish("OrderPaid", { orderId });
  return order;
}
```

See [examples/demo-app/order.ts](/Constraint-Driven Software Deveopment/examples/demo-app/order.ts), [examples/demo-app/checkout-buggy.ts](/Constraint-Driven Software Deveopment/examples/demo-app/checkout-buggy.ts), [examples/demo-app/checkout-fixed.ts](/Constraint-Driven Software Deveopment/examples/demo-app/checkout-fixed.ts), and [examples/demo-app/architecture.acl](/Constraint-Driven Software Deveopment/examples/demo-app/architecture.acl).

## Runtime Metrics

If present, `reports/runtime-metrics.json` is consumed for resource/time checks.

Example:

```json
{
  "dbQueriesPerRequest": 4,
  "executionTimeByScope": {
    "usecase": 250
  }
}
```

## Reports

Running `autopilot run` generates:

- [generated/architecture.tests.ts](/Constraint-Driven Software Deveopment/generated/architecture.tests.ts)
- [reports/violations.json](/Constraint-Driven Software Deveopment/reports/violations.json)
- [reports/radar.json](/Constraint-Driven Software Deveopment/reports/radar.json)
- [reports/tasks.json](/Constraint-Driven Software Deveopment/reports/tasks.json)
- `reports/task-*.prompt.md`

## Testing

```bash
npm test
```

Current suite covers parser, compiler/checker, radar engine, autopilot task generation, repair prompt generation, and pipeline integration.

## Merge Conflict Rules

AI Harness now supports a first change-architecture rule for merge resolution:

```acl
merge conflicts against main must preserve target branch changes
```

Current enforcement behavior:

- it inspects merge commits on the current branch that merged the protected branch
- it reconstructs textual conflict blocks from the merge base, local parent, and target parent
- it fails if the merge result drops the target-side conflict block entirely

Current limitation:

- v1 is merge-commit based, so it does not yet analyze conflict resolution that happened only during rebase

## CI

GitHub Actions workflow is provided at [.github/workflows/ci.yml](/Constraint-Driven Software Deveopment/.github/workflows/ci.yml).

It runs:

- `npm ci`
- `npm run policy:assemble`
- `npm run policy:check-version` on pull requests
- `npm test`
- `npm run run -- --project-root . --acl architecture.acl`
- `npm run run -- --project-root examples/demo-app --acl architecture.acl`

and uploads generated artifacts (`reports/**`, `generated/**`) even on failures.

## Community Operationalization Notes

- version ACL files with code
- enforce `autopilot run` in CI
- block merges on high/critical radar thresholds
- review generated repair prompts before automatic patching in production
- evolve rule coverage by adding parsers/checkers for your ecosystem

## AI Harness Governance

The recommended path from "architecture as advice" to "architecture as enforceable system" is to split rules by rate of change:

- platform/global rules: hard boundaries that should change rarely, such as ports existing, adapters satisfying ports, and domain purity constraints like `domain cannot use network`
- repo/local rules: faster-moving constraints tied to features, teams, or temporary migration windows

To guarantee absence of unapproved drift, treat the global rules as a separately governed artifact:

1. Put global constraints in a dedicated file or package such as `architecture.global.acl`.
2. Version that artifact explicitly and require a version bump for every approved rule change.
3. Protect that file or package with `CODEOWNERS`, branch protection, and required reviews from the architecture owners.
4. Make CI run `autopilot run` on every PR and fail the merge if the checked-in rule version and the enforced rule set diverge.
5. Keep repo-local constraints in a separate file such as `architecture.local.acl`, so teams can evolve local policy without weakening the hardened platform boundary.

That combination is the practical "AI Harness": architecture may evolve, but only through explicit, versioned constraint changes reviewed by the owners of the hard boundary rules.

## License

MIT
