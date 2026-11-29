# Release evidence

`scripts/release-gate.py` reads three files from this directory. A person or CI writes them when the proof exists, never a script that guesses; `ci-head.json` and `confirmations.json` are written for the commit that is tagged.

- `ci-head.json`: `{ "sha": "<HEAD>", "status": "success" }`
- `reviews.json`: `{ "reviews": [{ "family": "opus", "reviewer": "<name>", "report": "<path>", "verdict": "pass", "sha": "<HEAD>" }, ...] }`; at least one `opus` or `fable` review and one review from a family outside those two
- `confirmations.json`: keys `author-credit`, `demo-readthrough`, `traceability-check`, `irreversible-confirmation`, each `{ "by", "date", "note" }`

Run `LEAKGATE_TERMS=<path> python3 scripts/release-gate.py`; exit 0 only when every proof is present.

The repository history was rebuilt as a fresh history on 2026-11-28. Confirmations dated before that were given on the earlier private history. Reviews in `reviews.json` at shas that are not in this history are marked as superseded and do not count; the release uses reviews on a sha in this history with only `release/evidence/` changed since.
