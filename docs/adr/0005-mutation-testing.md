# 0005-mutation-testing: Mutation testing on gates and routing

- Status: accepted
- Date: 2026-10-30

## Context

Line coverage does not show whether tests detect a wrong gate verdict. Gates and routing are the critical decision logic.

## Decision

Stryker mutates gates and routing. The score must reach the threshold in `scripts/mutation-threshold.json`; a surviving mutant in a critical gate blocks. Proof: a deliberately weakened gate drops the score and exits 1. Test `mutation-score`.

## Alternatives considered

- Coverage thresholds only: cheap, but blind to weak assertions.
- Mutation on the whole code base: slow, little added value outside decision logic.

## Consequences

- Slower CI job, scoped to gates and routing.
- The threshold is a ratchet and changes only by explicit commit.
