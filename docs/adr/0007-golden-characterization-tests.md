# 0007-golden-characterization-tests: Golden and characterization tests before refactoring

- Status: accepted
- Date: 2026-10-30

## Context

The method existed as one large script with a large test suite before it was split into modules. A split must not change behaviour.

## Decision

Before the split, every existing test case (id, title, outcome) is frozen in `golden/test-inventory.json` and counted in `golden/COUNT`. After the split the case count is not lower and the golden outputs are equal. Golden data is frozen in the conformance lock. Test `golden-baseline`.

## Alternatives considered

- Rewrite tests during the split without an inventory: a silently dropped case goes unnoticed.
- Snapshot of the whole run output: brittle against harmless change.

## Consequences

- The inventory records titles, never private paths or data.
- Dropping a case needs an explicit, reviewed change to the inventory.
