# 0009-licensing: Licensing: Apache-2.0 for code, CC BY 4.0 for specification and documentation

- Status: accepted
- Date: 2026-10-30

## Context

The repository holds executable code and a specification meant to be implemented by others. The code needs a patent grant; the specification and docs need free reuse with attribution.

## Decision

Code is Apache-2.0. The specification, schemas and documentation are CC BY 4.0. Each file's licence is stated in REUSE metadata.

## Alternatives considered

- MIT for everything: no patent grant.
- Apache-2.0 for everything: awkward for prose.
- CC0 for the spec: loses attribution.

## Consequences

- Two licences must be marked per path and checked in CI.
- Implementers may reuse the specification text with attribution.
