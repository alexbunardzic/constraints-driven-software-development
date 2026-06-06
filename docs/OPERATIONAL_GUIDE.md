# Operational Guide

## Recommended CI Flow

1. Run `npm ci`
2. Run `npm run policy:assemble`
3. On pull requests, run `npm run policy:check-version -- --base-ref origin/<base-branch>`
4. Run `npm run run -- --project-root . --acl architecture.acl`
5. Run `npm test`
6. Fail build if:
   - parser errors exist
   - violations exist above team threshold
   - radar axis exceeds `warningMax` or `critical`
7. Attach reports as artifacts:
   - `reports/violations.json`
   - `reports/radar.json`
   - `reports/tasks.json`

## Governance

- Treat `architecture.acl` as source-of-truth architecture law.
- Do not manually edit generated files.
- Change architecture by pull request to ACL + implementation + tests.
- If you adopt merge-conflict preservation rules, run CI on branches that keep merge commits, because current enforcement evaluates merge commits against the protected branch.

## Extending

- Add language-specific scanners in `src/compiler/model-builder.ts`
- Add additional violation detectors in `src/compiler/checker.ts`
- Add richer repair routing in `src/autopilot/task-generator.ts`
