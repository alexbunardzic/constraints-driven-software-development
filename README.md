# Constraint-Driven Software Development

Executable architecture constraints for AI-assisted engineering.

This project operationalizes the ideas in `Constraint-Driven Software Development.md`:

- Architecture Constraint Language (ACL)
- Constraint Compiler (ACL -> generated tests + violations)
- Architecture Radar (five-axis risk scoring)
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

- 12-rule ACL grammar (plus syntax variants found in source material)
- static code model scanning for JS/TS imports and mutation/event patterns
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

1. Create or edit [architecture.acl](/Users/alexbunardzic_1/Documents/Alex Bunardzic Brand/Constraint-Driven Software Deveopment/architecture.acl).
2. Run the full loop:

```bash
npm run run
```

Or run stages separately:

```bash
npm run parse
npm run scan
npm run radar
npm run generate-tests
```

## ACL Grammar

### Structure declarations

```acl
layer <name>
component <pattern> in <layer>
event <pattern>
```

### Dependency constraints

```acl
<layer> may depend on <layer>
<layer> cannot depend on <layer>
<layer> has no dependencies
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

# Component mapping
component *.controller in controllers
component *.usecase in usecases
component *.entity in domain

# Events
event *.event

# Dependency constraints
controllers may depend on usecases
usecases may depend on domain
domain has no dependencies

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

See [examples/demo-app/order.ts](/Users/alexbunardzic_1/Documents/Alex Bunardzic Brand/Constraint-Driven Software Deveopment/examples/demo-app/order.ts), [examples/demo-app/checkout-buggy.ts](/Users/alexbunardzic_1/Documents/Alex Bunardzic Brand/Constraint-Driven Software Deveopment/examples/demo-app/checkout-buggy.ts), [examples/demo-app/checkout-fixed.ts](/Users/alexbunardzic_1/Documents/Alex Bunardzic Brand/Constraint-Driven Software Deveopment/examples/demo-app/checkout-fixed.ts), and [examples/demo-app/architecture.acl](/Users/alexbunardzic_1/Documents/Alex Bunardzic Brand/Constraint-Driven Software Deveopment/examples/demo-app/architecture.acl).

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

- [generated/architecture.tests.ts](/Users/alexbunardzic_1/Documents/Alex Bunardzic Brand/Constraint-Driven Software Deveopment/generated/architecture.tests.ts)
- [reports/violations.json](/Users/alexbunardzic_1/Documents/Alex Bunardzic Brand/Constraint-Driven Software Deveopment/reports/violations.json)
- [reports/radar.json](/Users/alexbunardzic_1/Documents/Alex Bunardzic Brand/Constraint-Driven Software Deveopment/reports/radar.json)
- [reports/tasks.json](/Users/alexbunardzic_1/Documents/Alex Bunardzic Brand/Constraint-Driven Software Deveopment/reports/tasks.json)
- `reports/task-*.prompt.md`

## Testing

```bash
npm test
```

Current suite covers parser, compiler/checker, radar engine, autopilot task generation, repair prompt generation, and pipeline integration.

## CI

GitHub Actions workflow is provided at [.github/workflows/ci.yml](/Users/alexbunardzic_1/Documents/Alex Bunardzic Brand/Constraint-Driven Software Deveopment/.github/workflows/ci.yml).

It runs:

- `npm ci`
- `npm test`
- `npm run run -- --project-root examples/demo-app --acl architecture.acl`

and uploads generated artifacts (`reports/**`, `generated/**`) even on failures.

## Community Operationalization Notes

- version ACL files with code
- enforce `autopilot run` in CI
- block merges on high/critical radar thresholds
- review generated repair prompts before automatic patching in production
- evolve rule coverage by adding parsers/checkers for your ecosystem

## License

MIT
