# Limits of the evals

## What replay proves and what it does not

Replay plays recorded agent answers and recorded scorer answers back through the scoring code, offline, with no network and no live call. Replay does not prove quality. It proves that the scoring, ratchet, baseline-diff and invalidation logic behave the same way on the same recordings, byte for byte, and that a lowered score, an expired recording, a changed rubric or a scorer equal to the generator is caught.

The ratchet proves non-regression of the recorded scores between versions. It says nothing about whether the method produces good sessions.

## Where a quality claim may come from

Only from the baseline difference on live runs of the held-out set: the same cases, the same rubric and the same scorer for the method and for the bare prompt in `baseline-prompt.md`. Nothing else in this directory supports a quality claim.

## The committed recordings are synthetic fixtures

Every recording in `recordings/` is marked `"synthetic": true`. Case inputs, generated outputs and scorer answers are hand-written test data with hand-assigned scores. No model produced them. The baseline difference in `BASELINE.md` computed from them demonstrates the tooling, not the method. Real recordings replace them through `node evals/run.js ingest`; see `LIVE.md`.

## Sample size

- 5 tune cases and 5 held-out cases: one per kind in each set. The baseline difference rests on n=5 held-out cases. That is an indication, never statistical evidence; the report states this on every run.
- With n=5 and a 0 to 4 scale, one case moving by one point shifts a criterion mean by 0.2. Differences smaller than that are noise.
- Scores are the mean of several scorer runs per recording; the standard deviation over those runs is reported by `calibrate`. That spread covers scorer sampling noise only, not generator variance, because each case is generated once per arm.
- Calibration against humans needs at least 5 cases scored by at least one human rater. With 5 cases it is reported as mean absolute difference and within-one agreement, not as a correlation or confidence interval. No human scores exist yet: `calibration/human-scores.json` has no raters and `calibrate` reports `pending-human`.

## Scorer bias

- The scorer is a model and may prefer outputs that look like its own or that use the rubric's vocabulary. A different model than the generator reduces this but does not remove it.
- The method output uses the rubric's terms by design; the bare baseline does not. Part of any difference may be vocabulary and not substance. Only human calibration can bound this.
- One rubric, written by the method's author, defines the criteria. The criteria may favour the method.

## Held-out set and drift

- Prompts and the rubric may be tuned on the tune set only. `ledger.json` seals the rubric hash and the baseline prompt hash against the held-out case list. Editing either after sealing makes the diff fail until `consume` records the reason, after which the held-out set is consumed and its claim is void.
- The ledger tracks the rubric and the baseline prompt. It does not yet hash the method's own prompts under `src/`; changing those after seeing held-out results must be recorded by hand with `consume`.
- Recordings carry a model id, a recording date and an expiry of 180 days. A newer model version is not detected automatically: the expiry is the only drift guard.
- Replay compares against recorded model behaviour of one model version. A different model version can behave differently with the same prompts.

## Scope

Five case kinds: talk, workshop, slice-dirt, delivery-retro, audit. Other formats, languages and conference types are not covered.

## The 2026-11-02 live run

- Only the held-out set was run; the tune set was not (no tuning against live scores).
- n=5, one generator (`claude-sonnet-5-5`), one scorer (`claude-opus-5-5`), 3 replies per output; no human calibration yet.
- The case inputs are thin and do not fit `schemas/args.schema.json`; args were derived by hand in `evals/live/args/`.
- The scorer saw the method's final report (plus the increment for slice mode), not its structured claim, persona and load-bearing fields. Checked afterwards on the stored structured output of three runs (talk-02, audit-02, slice-dirt-02): `claim` and `loadBearing` are null there, because the why-now gate stayed unresolved, so a rescoring cannot raise single_claim_testable or load_bearing; the 0 on single_claim_testable is real for those runs. The structured output of workshop-02 and delivery-retro-02 was not stored. A rescoring on the full output could still change persona_coverage; it was not run.
- The baseline subagents ran inside a workspace that supplies rule files to every subagent, so the baseline outputs carry some of that vocabulary (hypothesis markers, evidence-register wording). That raises the baseline on no_invented_evidence and is not removed.
- The method's why-now gate stayed unresolved on every submission case; the cases have no evidence text, so this is expected, but it also leaves the report without a firm single claim.
- `postDeliveryReport` is a string or an object in the schema, but the code reads object fields only; a string yields empty fields. Open issue.

## min_delta

`min_delta` in `evals/BASELINE.json` is 0 for every criterion: the committed floor only requires the method not to fall below the baseline. The synthetic fixtures meet it by construction. The live result in `evals/live/RESULT.md` does not meet it on single_claim_testable (-1.4667), and no floor has been raised or lowered to hide that. A higher floor is meaningful only after the live comparison is rescored and calibrated against humans.
