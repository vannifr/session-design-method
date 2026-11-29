# 0002-pure-gates-and-routing: Functional core: pure gates, routing and schema validation

- Status: accepted
- Date: 2026-10-30

## Context

Gate verdicts and feedback-edge routing decide which phase re-runs. Hidden I/O or time would make runs irreproducible and hard to test.

## Decision

Gates, routing and schema validation are pure functions: same input, same output, no I/O. Only the orchestrator calls agents. A gate is registered by adding a file and one registry line; the orchestrator does not change (open-closed, proven by a contract test with a probe gate). The phase loop is an explicit state machine with a transition table added to this directory at the module split; every transition has a test.

## Alternatives considered

- Gates inline in the orchestrator: fewer files, but every new gate edits critical code.
- Implicit loop control flow: shorter, but termination and valid transitions cannot be tabulated.

## Consequences

- Gates and routing are cheap to property-test and mutation-test.
- Parse at the boundary: the core never sees raw input.
- Tests: `tests/arch/gates-pure.test.js` (purity and determinism), `tests/unit/gates.test.js` (gate verdicts), `tests/unit/routing.test.js` (feedback-edge routing).
