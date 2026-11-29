Reviewer: claude-fable-5-2 (Fable 5.2), general-purpose agent, read-only. Reviewed sha ddd7fca2f776a1e61a1b3bd60e732d4e176687b8. Verdict: pass. Rounds before this one found and fixed the blockers listed in earlier reports.

# Review 7: commit ddd7fca (clone public5)

Reviewer model: Fable 5.2 (claude-fable-5-2). Read-only; nothing edited; the private terms file was passed by path to the leak gate only and never read.

## VERDICT: pass

No remaining blockers. The one blocker of review 6 (B1) is resolved for what the repository claims.

## Commands run (Node 22.23.1)

- `LEAKGATE_TERMS=<path> python3 scripts/leakgate.py --history . --fresh-clone`: "leakgate: clean", exit 0.
- `python3 scripts/nfr-check.py --strict`: "explained, not met: 4", "ok", exit 0.
- `node --test tests/unit/ci-gates.test.js tests/unit/release-gate.test.js`: 40 pass, 0 fail.
- `node scripts/lock-check.js --history --baseline $(git rev-list --max-parents=0 HEAD) .`: "lock-check: history ok", exit 0.
- Same command verbatim as in CONTRIBUTING.md:31 (no trailing `.`): "history ok", exit 0.
- Extra, all exit 0: `lock-check.js` (ok fb4cc95b0607, 59 files, unchanged from review 6), `must-fail.js` (all proven), `docs-check.js links`, `docs-check.js sections`, `community-check.js`, `ci-pins-check.py`, `versioning-check.js`, `inclusive-check.js`.
- Still exit 2, now documented: `node scripts/lock-check.js --history` without `--baseline` (default `89761c2` at `scripts/lock-check.js:8` is absent from this history).
- Not run: `npm run gates`, `npm test`, mutation run, `npm audit`.

## B1 of review 6: resolved

- `CONTRIBUTING.md:31` now gives `node scripts/lock-check.js --history --baseline $(git rev-list --max-parents=0 HEAD)` and states that the built-in default baseline predates this history. The command works on a full clone and the claim about what it guards matches `scripts/lock-check.js:63-75`.
- The range `root..HEAD` scans ddd7fca (docs only) and excludes the root commit itself; correct, since the root necessarily contains locked files and `src/` together.
- The diff a3531fd..ddd7fca is exactly one line in `CONTRIBUTING.md`; no locked file, no `src/`, lock digest unchanged. All tree findings of review 6 therefore carry over.

## Confirmations

- History: two commits, linear (a3531fd root, ddd7fca). Refs: `refs/heads/main` and `refs/remotes/origin/main` only; no tags, no stash; working tree clean. `git ls-remote origin`: HEAD and main = ddd7fca.
- Identity on both commits: public handle with the GitHub noreply address as author and committer; no trailers, no attribution line, no session link.
[line removed before publication: it quoted text that matched the maintainer private terms list]

## Blockers

None.

## Nits (non-blocking)

1. `conformance/LOCK-HISTORY-EXCEPTIONS:1`: the sha is absent from this history and the reason says "history rewrite is forbidden" in a freshly started history. Inert (exempts nothing); downgraded from B1 because the documented command now works. Locked file, so cleaning it needs the lock procedure.
2. `scripts/lock-check.js:8`: default `BASELINE` still dead; the bare `--history` exits 2 with "run it from a full clone", a misleading hint. Documented in CONTRIBUTING.md:31; CI (`.github/workflows/ci.yml`, `package.json` gates) does not run `--history` at all, so the split rule is enforced by convention only.
3. Accepted, unchanged: `.gitignore:9-10` maintainer paths; stale evidence reports; confirmations dated before the fresh history; `scripts/export.sh` and `scripts/fresh-start.sh`.
4. Carried over: `package.json:3` `"private": true`; `CITATION.cff:6` single licence value; `docs/how-to/release-fresh-history.md:11` names another root commit subject.

## Criteria from rp2.md

1. Claims versus repository: pass. CONTRIBUTING.md:31 now holds; NFR row 4 is "explained, not met" and says so.
2. `docs/naming.md`: unchanged since review 6, not re-checked.
3. `scripts/nfr-check.py` strict mode and tests: 40 of 40 pass.
4. Private data, secrets, names, home paths: clean in tree and in both commits.

## CI (judged separately, not part of the verdict)

- Workflow `ci` on ddd7fca: in progress at review time (run 46253185740). No conclusion.
- On a3531fd: `ci` cancelled (superseded by the new push), `scorecard` failure because the repository is private. No scorecard run listed for ddd7fca yet.

## Release state (not part of the verdict)

Repository is PRIVATE on GitHub. Release evidence for ddd7fca (ci-head, counting review, irreversible confirmation) not present: by design, written after the reviews.

## Unverified

- Final conclusion of `ci` on ddd7fca; `npm run gates`, `npm test`, mutation run, `npm audit` locally.
- Scorecard result once public; pinned action SHAs; GitHub private vulnerability reporting setting.
- `docs/naming.md` lookups (not repeated).
