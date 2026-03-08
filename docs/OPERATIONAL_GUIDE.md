# Operational Guide

## Recommended CI Flow

1. Run `npm ci`
2. Run `npm run run`
3. Fail build if:
   - parser errors exist
   - violations exist above team threshold
   - radar axis exceeds `warningMax` or `critical`
4. Attach reports as artifacts:
   - `reports/violations.json`
   - `reports/radar.json`
   - `reports/tasks.json`

## Governance

- Treat `architecture.acl` as source-of-truth architecture law.
- Do not manually edit generated files.
- Change architecture by pull request to ACL + implementation + tests.

## Extending

- Add language-specific scanners in `src/compiler/model-builder.ts`
- Add additional violation detectors in `src/compiler/checker.ts`
- Add richer repair routing in `src/autopilot/task-generator.ts`
