# 0008-arch-check-adr-coverage: arch-check: every pattern has an ADR

- Status: accepted
- Date: 2026-10-30

## Context

ADRs rot when nothing ties them to the patterns they justify; deviations must become new ADRs, not silent changes.

## Decision

`scripts/arch-check.js` reads the pattern registry `scripts/arch-patterns.json`, verifies that each pattern has an existing ADR with the required MADR headings, and exits 1 on any gap. With `--require-tests` it also verifies that each pattern's test file exists. Test `tests/arch-check.test.js`.

## Alternatives considered

- Convention only: not enforced.
- Parsing ADR status for supersession: deferred until a first superseded ADR exists.

## Consequences

- Adding a pattern requires an ADR and a registry line in the same commit.
- The check is structural: it does not judge ADR quality.
