# 0004-dependency-rules: Enforced dependency direction with dependency-cruiser

- Status: accepted
- Date: 2026-10-30

## Context

Layering that is only documented erodes. Phases must stay independent so a phase can change without touching another.

## Decision

dependency-cruiser enforces: phase modules do not import each other (only schemas and gates), the core never imports adapters, no cycles. Test `layer-rules`; a planted import between two phases must exit 1.

## Alternatives considered

- Lint rule per import: weaker on cycles.
- Review only: not enforceable.

## Consequences

- A violation fails CI.
- The rules file `.dependency-cruiser.cjs` is critical and reviewed as such.
