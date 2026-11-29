# Running the evals live

Status: not run. Estimated cost in `COST.md` is above a small run. A person with provider access runs this and approves the spend.

Order matters for the held-out guard: tune first, held-out last, and do not edit `rubric.md` or `baseline-prompt.md` after the held-out run. If you must, run `node evals/run.js consume --reason "<why>"`; the held-out claim is then void.

1. Run the method on each case in `cases/tune/` with the generator model, through the Workflow tool, once per case.
2. Run the bare prompt `baseline-prompt.md` plus the case input once per case with the same generator model.
3. Score each output 3 times with a different scorer model, blind to the arm, using `rubric.md`. The scorer must return one JSON object with the five criterion ids and integer values 0 to 4.
4. Write one JSON file per case and arm with the fields `case_id`, `arm` (`method` or `baseline`), `generator_model`, `scorer_model`, `output`, `scorer_replies` (the three raw JSON strings), then record it:

```
node evals/run.js ingest path/to/live-result.json
```

`ingest` writes `recordings/<case>.<arm>.json` with the rubric hash, the input hash, today's date and an expiry 180 days later, marked `"synthetic": false`.

5. Repeat 1 to 4 for `cases/heldout/` last, then:

```
node evals/run.js replay && node evals/run.js baseline-write && node evals/run.js history-append && node evals/run.js diff
```

6. Add human scores of the five calibration cases to `calibration/human-scores.json`, then `node evals/run.js calibrate --require-human`.

Delete the synthetic fixture recordings for any case once its live recording replaces it; replay fails when a case lacks a recording.
