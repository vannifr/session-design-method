# 0010-source-file-extension-and-typescript: Source file extension and TypeScript choice

- Status: accepted
- Date: 2026-10-30

## Context

Spec 03 requires the phase modules to use an extension decided in an ADR. Source is TypeScript (ADR 0003) and the bundle is plain JavaScript.

## Decision

Source files use `.ts` with ES module syntax. The single output is `.js` in `dist/`. Tests and scripts that run directly under Node stay `.js` (CommonJS or ESM per file, declared in `package.json`). If the bundler cannot produce a file the Workflow tool loads, fall back to JavaScript with `.d.ts` and record that as a new ADR.

## Alternatives considered

- `.mts`: unnecessary when `package.json` declares the module type.
- `.js` with JSDoc types: needs comments, which the repository forbids.

## Consequences

- One source extension in `src/`, one output extension in `dist/`.
- Tooling (tsc, eslint, knip) treats `src/` as TypeScript only.
