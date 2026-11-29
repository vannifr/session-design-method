# Contributing

This project has one maintainer and no support is promised, but a small, focused pull request is welcome: it will be read, though a reply time is not guaranteed. Open an issue first for anything that touches locked files or the specification. See [GOVERNANCE.md](GOVERNANCE.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## A first small fix

1. Set up: `npm ci`, then `npm run build`.
2. Change code under `src/`, an adapter under `adapters/`, or documentation under `docs/`. Files under `conformance/`, `schemas/` and `spec/SPEC.md` are locked (below); open an issue first.
3. Run `npm run test:runtime` for a quick check (Node 18 or later) and `npm test` and `npm run gates` before you send anything (Node 22, as in CI).
4. The history scan and `release-gate.py` need a private terms list that only the maintainer holds. Without it, run everything else; in CI the leakgate step prints "skipped" and passes for a pull request from another repository, while a push on a fork without the secret fails that step. Mutation testing is slow and runs in the deep CI job. `npm run gates` runs about 18 steps; run it on Linux or macOS (Windows is untested).
5. `conformance/LOCK-HISTORY-EXCEPTIONS` lists the commits that the lock history check accepts as exceptions (one sha and a reason per line); do not add to it in a pull request.

## Repository layout

- `src/`: the method core (TypeScript, one bundle).
- `adapters/`: the Workflow tool and plain Node runners, with the shared bridge in `adapters/common/`.
- `spec/`, `schemas/`, `conformance/`: the specification, its schemas and the conformance suite (locked).
- `tests/`, `golden/`, `evals/`: unit tests, characterisation fixtures and offline evals.
- `docs/`, `examples/`: documentation and the demo.

## Locked files

`conformance/LOCK` holds a sha256 over `conformance/`, `schemas/` and the scripts `scripts/must-coverage.js`, `scripts/must-fail.js`, `scripts/lock-check.js` and `scripts/schema-lite.js`. `node scripts/lock-check.js` fails when any of them differs from the lock.

A change to a locked file (including `spec/SPEC.md`) goes in its own commit series:

1. Change the locked files in one or more commits that touch nothing under `src/`.
2. Run `node scripts/must-fail.js` and `node --test conformance/`.
3. Refresh the lock with `node scripts/lock-check.js --write` and commit only `conformance/LOCK`, as the last commit.

`node scripts/lock-check.js --history --baseline $(git rev-list --max-parents=0 HEAD)` (the root commit of this history; the built-in default baseline predates it) fails when a commit after the baseline changes both locked files and `src/`, or changes `conformance/LOCK` together with anything else. This keeps the tests from being edited in the same commit as the code they judge.

## Checks before a commit

The short list `node --test conformance/`, `node scripts/must-coverage.js`, `node scripts/lock-check.js`, `node scripts/must-fail.js` is the minimum; `npm run gates` (step 3 above) is the full set and the one CI runs.
