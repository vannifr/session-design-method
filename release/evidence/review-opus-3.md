# Opus review, round 3 (commit 2829dcd)

Reviewer: Opus (verify-work). Verdict: fail.

Blocking for release:
- release-gate is missing nfr-strict, ci-head, reviews and the four human confirmations.
- `private: true` in `package.json`.
- `security/allowed-signers` is missing.
- `evals/BASELINE.json:9-15` has `min_delta` 0.
- Mutation break threshold is 75 while the measured score is 84.84.
- History contains internal content (deleted `export-todo.md`, `golden/TODO.md`, `export-allowlist.txt`); handled by the fresh-start release.

Other findings:
- Dutch test identifiers.
- `NOTICE.md` author name differed from the docs test requirement.
- NFR rows 2, 16 and 20 overclaimed.

Non-blocking:
- Stale `security/TODO-T5.md`.
- `docs/ci-registration.md` describes private infrastructure and carries unverified digests.
