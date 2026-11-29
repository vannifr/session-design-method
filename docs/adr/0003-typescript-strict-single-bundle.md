# 0003-typescript-strict-single-bundle: TypeScript strict source built to one bundle

- Status: accepted
- Date: 2026-10-30

## Context

The Workflow tool loads a single JavaScript file. Contributors need types without comments, since the code carries no comments by rule.

## Decision

Source is TypeScript with `strict` enabled, compiled and bundled deterministically to one JavaScript file in `dist/`. Two builds yield the same sha256. `tsc --noEmit` runs in CI (test `tsc-strict`).

## Alternatives considered

- Plain JavaScript with `.d.ts` files: the fallback if the bundle blocks loading in the Workflow tool, to be recorded as a new ADR.
- Multiple output files: not loadable by the tool.

## Consequences

- Types document the ports and models.
- A build step is required and its reproducibility must be tested.
- Tests run against `dist/` and fixtures.
