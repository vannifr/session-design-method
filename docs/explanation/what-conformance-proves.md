# What conformance proves, and what it does not

## What a pass proves

The conformance suite in `conformance/` runs against an adapter. A pass at a level means, for each MUST of that level (`SDM-NNN` in [the specification](../../spec/SPEC.md)):

- The adapter's behaviour matches the requirement on the tested inputs: phase order, skips with reasons, caps, error messages, gate verdicts, routing, replay idempotence and so on.
- The result validates against the published schemas.
- Honesty rules hold mechanically: unknown evidence ids fail the evidence gate, placeholders are not replaced with invented content, P0 is never an agent step, nothing is written or published.

Supporting checks make the suite itself harder to cheat:

- `must-coverage` fails when a MUST has no test or a test names an unknown id.
- `lock-check` fails when a conformance file or schema changes without a refreshed lock, and its history mode fails when tests and code change in one commit.
- `must-fail` checks plant a defect and require the suite to turn red. A no-op core is run through the suite and must fail every MUST.

## What a pass does not prove

- Not that the method produces good sessions. Conformance checks structure and safety, not the quality of any text. A model that returns nonsense in the right shape passes.
- Not that a model behaves well. Tests use stub agents and recorded answers.
- Not that the specification is the right method. It is one author's method, written down so it can be implemented and checked.
- Not recognition by any body. No standards organisation has reviewed or endorsed this specification; the word "conformance" here means "passes this suite".
- Not coverage beyond the listed MUSTs. Behaviour the specification does not state is outside the claim.

## Where a quality claim could come from

Only from a live baseline comparison: the same cases, rubric and scorer for the method and for a bare prompt, with human calibration. The offline evals demonstrate that tooling; the committed recordings are synthetic. See [how to run the evals](../how-to/run-evals.md) and [the limits of the evals](../../evals/LIMITS.md).

## Reading a claim

A claim such as `Gates, spec 1.0` says: this implementation passes the suite for the Core and Gates MUSTs of spec 1.0. It says nothing else. See [levels](../reference/levels.md).
