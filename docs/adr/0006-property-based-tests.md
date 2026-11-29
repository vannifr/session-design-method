# 0006-property-based-tests: Property-based tests for termination and routing validity

- Status: accepted
- Date: 2026-10-30

## Context

The feedback loop must terminate and routing must never target a missing phase; example tests cannot cover that input space.

## Decision

fast-check properties show that the loop ends within the cap for any finding sequence and that routing only returns existing phases. They run with `node --test conformance/properties/`. Test `loop-terminates`.

## Alternatives considered

- Hand-picked examples only: misses combinations.
- Formal model checking: proportionate to neither size nor risk.

## Consequences

- Seeds are logged so a failure replays.
- One extra dev dependency, pinned to a major version.
