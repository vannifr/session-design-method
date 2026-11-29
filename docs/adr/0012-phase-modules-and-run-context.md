# 0012-phase-modules-and-run-context: Phase modules with an explicit run context

- Status: accepted
- Date: 2026-10-30

## Context

The orchestrator was one 1205-line function sharing mutable locals between every phase. It needed a 1300-line size exception and the layer rule for phases could not be exercised, because no phase module existed.

## Decision

Layers, lowest first: core, phases, modes, flow, orchestrator. A `Ctx` object (`log`, `phase`, `budget`, `safeAgent`, `runParallelSafe`, immutable `input`, mutable `state`) is built once per run in `src/core/ctx.ts` and passed explicitly as `cx` to every extracted function. Derived inputs live in `core/input.ts`, run state in `core/state.ts` (module-level mutable state is removed, so runs cannot leak into each other), agent tools in `core/agent.ts`. Phases p1..p11 are separate files that import only core, gates, routing, schemas and ports and never each other. Modes (retro, mining, slice) never import each other except `modes/shared`. `flow/pipeline.ts` sequences the phases, `flow/revision.ts` owns the bounded revision loop, `flow/highway.ts` the slice highway. `src/orchestrator.ts` only selects the mode and builds the result. The size-limit exception is removed; every module stays within the global limit. dependency-cruiser enforces the layers and `scripts/must-fail-gates.js` plants one violation per rule.

## Alternatives considered

- Keep one function and raise the limit: hides the coupling.
- A class holding the state: same coupling, harder to bundle and to test.

## Consequences

- Behaviour is byte-identical: golden replay, all sdm cases and the bundle hash were checked after the split.
- A new phase is a new file plus one call in `flow/pipeline.ts`.
- State fields are listed once, in `RunState`.
