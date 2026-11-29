# 0013-mutation-scope: Mutation scope is gates, routing and the spec result mapping

- Status: accepted
- Date: 2026-10-30

## Context

The first mutation run covered only `src/gates` and `src/routing`. A review asked for `src/phases` and `src/flow` as well. The behaviour that used to live in the adapter bridge (planning, validation, ceilings, gate statuses, result mapping) now lives in `src/spec` and is reachable only through the library bundle.

## Decision

Stryker mutates `src/gates`, `src/routing` and `src/spec`, against the unit tests that load `dist/lib.cjs`. The score must stay at or above the break threshold in `scripts/mutation-threshold.json`.

`src/phases` and `src/flow` are not mutated. Their only test harness is the golden replay in `tests/sdm.test.js`, which runs the monolithic bundle in a `vm` context. Stryker's instrumentation needs globals the harness does not provide (`Function`), so the dry run fails with `UNKNOWN_GLOBAL`. Running the mutants would also mean 3318 mutants at roughly 40 minutes, against about 6 minutes for the current scope. The unit tests do not exercise phases and flow in isolation, so mutating them against those tests would measure nothing.

These modules remain covered by the 212 golden replay cases, the conformance suite on both adapters and the architecture rules.

## Alternatives considered

- Mutate phases and flow with the golden harness: blocked by the missing globals.
- Add the missing globals to the harness: changes the golden harness, which pins the behaviour; not worth the risk for this gain.
- Lower the threshold: hides weak tests.

## Consequences

- The reported score covers gates, routing and the spec mapping only; it is not a claim about phases and flow.
- Widening the scope needs a unit-level harness for phases and flow first (roadmap item).
