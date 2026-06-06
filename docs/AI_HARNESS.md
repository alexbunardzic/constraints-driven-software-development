# AI Harness

AI Harness is the change architecture layer on top of the system architecture.

Its job is not just to describe the target architecture, but to constrain how that architecture is allowed to evolve over time.

## Principle

Encode rules by rate of change:

- slow-changing, organization-level rules belong at the platform layer
- faster-moving, team or feature rules belong at the repo layer

That split keeps the hard boundaries stable without freezing normal development.

## Recommended Governance Model

1. Keep hardened rules in a separate artifact such as `architecture.global.acl`.
2. Version that artifact independently from application code.
3. Require an explicit version change for any modification to a hardened rule.
4. Protect the hardened rule artifact with `CODEOWNERS` and branch protection.
5. Run `autopilot run` in CI and fail if code or ACL changes violate the approved rule set.
6. Keep repo-local policy in a separate artifact such as `architecture.local.acl`.

## What Counts As A Hardened Rule

Good candidates:

- the domain layer cannot use network APIs or libraries
- required ports must exist
- adapters must satisfy the port contract they claim to implement
- the domain layer must not depend on infrastructure
- merge conflicts against `main` must preserve target branch changes

Poor candidates:

- temporary migration exceptions
- feature-specific throughput thresholds
- short-lived integration rules during a rewrite

## Why This Guarantees Approved Evolution

Code alone cannot guarantee that nobody edits a rule file.

The guarantee comes from combining:

- executable checks inside the repo
- protected ownership of the hardened rule artifact
- mandatory CI enforcement
- explicit version changes for every approved rule evolution

That turns drift from an invisible side effect into an auditable architectural change.

For step-by-step adoption guidance, see `docs/HARDENED_RULES_ADOPTION.md`.
