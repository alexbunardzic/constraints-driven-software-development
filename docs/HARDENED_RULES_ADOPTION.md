# Hardened Rules Adoption Guide

This guide explains how to adopt hardened architectural rules so they cannot drift without explicit approval.

The target outcome is:

- code changes cannot bypass the approved boundary rules
- rule changes are visible, reviewed, and versioned
- CI rejects unapproved architectural drift on every pull request

## What This Protects

Hardened rules are the slow-changing architectural boundaries that should not move casually.

Examples:

- the domain layer cannot use network APIs or libraries
- required ports must exist
- adapters must satisfy the ports they claim to implement
- the domain layer cannot depend on infrastructure
- merge conflicts against `main` must preserve target branch changes

These are different from local or temporary rules, which should stay easier to revise.

## Current Tooling Constraint

The current CLI consumes a single ACL file, typically `architecture.acl`.

That means the preferred end state is:

- `architecture.global.acl` for hardened rules
- `architecture.local.acl` for repo or feature rules
- a generated or assembled `architecture.acl` used by `autopilot run`

If you do not yet have ACL composition in your toolchain, start with the minimal path:

- keep hardened rules in a clearly marked section at the top of `architecture.acl`
- protect that file with ownership and review controls

## Recommended File Layout

Preferred layout:

```text
architecture.global.acl
architecture.local.acl
architecture.version.json
architecture.acl
```

Suggested responsibilities:

- `architecture.global.acl`: slow-changing platform rules
- `architecture.local.acl`: team, feature, or migration rules
- `architecture.version.json`: explicit version for hardened-rule changes
- `architecture.acl`: assembled file consumed by the current CLI

Example `architecture.version.json`:

```json
{
  "globalRulesVersion": "1.3.0"
}
```

## Step 1: Separate Hardened Rules

Move the stable rules into `architecture.global.acl`.

Example:

```acl
layer domain
layer ports
layer adapters

component *.port.ts in ports
component *.adapter.ts in adapters

port *.port.ts in ports
adapter http.adapter.ts in adapters implements scheduling.port.ts

domain has no dependencies
domain cannot use network
merge conflicts against main must preserve target branch changes
```

For this merge rule, the current AI Harness implementation evaluates merge commits that merged the protected branch into the current branch. If your team resolves conflicts only during rebase, treat that as a later extension point rather than assuming it is already enforced.

Put faster-moving rules in `architecture.local.acl`.

Examples:

- temporary migration allowances
- feature-specific event rules
- team-specific operational thresholds

## Step 2: Assemble The Effective ACL

Because the current CLI reads one ACL file, assemble the effective policy into `architecture.acl`.

The simplest approach is a small script that concatenates the global and local files in a fixed order:

```bash
npm run policy:assemble
```

Use that assembled `architecture.acl` as the only file passed to `autopilot run`.

If you are not ready for composition, keep everything in `architecture.acl` for now and skip this step.

## Step 3: Require Explicit Version Bumps

Any pull request that changes `architecture.global.acl` must also change `architecture.version.json`.

This is the key governance signal:

- implementation changes are normal code evolution
- hardened-rule changes are architectural law changes

Reviewers should reject any PR that changes hardened rules without a corresponding version bump and explanation.

## Step 4: Protect Ownership With CODEOWNERS

Add the hardened artifacts to `CODEOWNERS`.

This repo includes a starter template at `.github/CODEOWNERS.example`.

Example:

```text
/architecture.global.acl @architecture-owners
/architecture.version.json @architecture-owners
```

If you are still using one file, protect that file directly:

```text
/architecture.acl @architecture-owners
```

This does not enforce the rules by itself. It enforces who is allowed to approve changes to the rules.

## Step 5: Enable Branch Protection

Configure repository protection so that:

- pull requests are required
- `CODEOWNERS` review is required
- CI must pass before merge
- direct pushes to the protected branch are blocked

Without branch protection, `CODEOWNERS` is advisory. With branch protection, it becomes enforceable.

## Step 6: Run Architecture Enforcement On Every PR

Make CI assemble the effective ACL, then run the architecture pipeline on every pull request.

Example GitHub Actions step:

```yaml
- name: Assemble architecture policy
  run: cat architecture.global.acl architecture.local.acl > architecture.acl

- name: Enforce architecture
  run: npm run run -- --acl architecture.acl
```

If you use only one file:

```yaml
- name: Enforce architecture
  run: npm run run -- --acl architecture.acl
```

The PR should fail when:

- code violates an approved rule
- a hardened rule changed without proper review
- the assembled ACL is invalid

## Step 7: Add A Review Policy For Hardened Rule Changes

Every PR that changes hardened rules should answer:

1. What boundary is changing?
2. Why is the existing rule no longer correct?
3. What systems or teams are affected?
4. What version bump is being applied?
5. What compensating checks or migration steps are needed?

This is where architecture becomes explicit governance instead of tacit advice.

## Step 8: Roll Out In Two Phases

Recommended rollout:

1. Start by protecting the current `architecture.acl`.
2. Introduce `architecture.global.acl` and `architecture.local.acl`.
3. Add the assembly step in CI.
4. Require version bumps for global-rule changes.
5. Tighten branch protection once the workflow is stable.

That avoids blocking delivery while the governance model is still being introduced.

## Minimum Viable Adoption

If you want the smallest possible adoption path in the current repo, do this first:

1. Keep hardened rules at the top of `architecture.acl`.
2. Add `architecture.acl` to `CODEOWNERS`.
3. Require branch protection and owner review.
4. Run `npm run run` in CI on every PR.
5. Require a documented version bump whenever those hardened rules change.

This is weaker than full global/local separation, but it already moves you from advice to enforcement.

## What Actually Guarantees No Unapproved Drift

Tests are necessary, but they are not sufficient.

The guarantee comes from the combination of:

- executable checks in the codebase
- protected ownership of the hardened rule artifacts
- required CI enforcement on every PR
- explicit versioning of hardened-rule changes

Code can detect violations of the current rules.

Repository governance is what prevents silent modification of those rules themselves.
