# 0011-vendored-byte-identical-bundle: Vendored byte-identical bundle with sha256 pin

- Status: accepted
- Date: 2026-10-30

## Context

An instance repository uses the released bundle. A submodule with a symlink is brittle: worktrees do not initialise submodules, symlinks can dangle, and the public repository does not exist before release.

## Decision

This repository builds the bundle with `scripts/build.js`: it writes `dist/session-design-method.js` and `dist/session-design-method.js.sha256` (one line, `<sha256>  session-design-method.js`), plus `dist/lib.cjs` for the Node runner. `scripts/export.sh` copies an allowlisted set of files unchanged into `export/` (for example `.claude/workflows/session-design-method.js`), runs the leak gate first and refuses to export if it fails.

The instance repository commits the bundle as a plain file next to a version marker and a `.sha256` file, and its verify step keeps the workflow file byte-identical to the vendored bundle. The fetch-and-pin step (`update-core`, refusing on a hash mismatch) and the local override path are instance-side tooling and are not part of this repository. Brand rules stay in instance config, never in the bundle.

## Alternatives considered

- Git submodule with symlink: breaks in worktrees.
- npm dependency: pulls a package manager into a loader that takes one file.

## Consequences

- A bump is its own commit.
- Drift is detected by a check, not prevented by structure.
