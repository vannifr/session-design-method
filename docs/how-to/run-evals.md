# How to run the evals

The evals compare the method with a bare prompt on the same cases, the same rubric and the same scorer. Read [the limits of the evals](../../evals/LIMITS.md) first: they say what the numbers can and cannot support.

## Replay, offline

Replay plays recorded generator and scorer answers back through the scoring code. No model is called.

```sh
npm run evals:replay
npm run evals:ratchet
npm run evals:diff
npm run evals:calibrate
```

- `evals:replay` scores every recording and prints a canonical JSON summary; it fails when a recording is missing, expired, or made against a different rubric or input.
- `evals:ratchet` fails when a core criterion scores lower than in the previous recorded version.
- `evals:diff` computes the baseline difference on the held-out set.
- `evals:calibrate` compares scorer answers with human scores; without human scores it reports `pending-human`.

The recordings committed here are synthetic fixtures, marked `"synthetic": true`. They demonstrate the tooling, not the method.

## Live, with a real model

A live run needs a person with provider access who approves the spend. The generator and the scorer must be different models. The step-by-step procedure, the order (tune set first, held-out set last) and the ingest command are in [the live-run guide](../../evals/LIVE.md); the call counts per run are in [the cost estimate](../../evals/COST.md).

Two rules that protect the result:

- Do not edit the rubric or the baseline prompt after the held-out run. The ledger seals both; editing afterwards makes `diff` fail until `consume` records a reason, and the held-out claim is then void.
- Report the sample size with every result. Five held-out cases is an indication, never statistical evidence.

Where each criterion comes from: [the rubric](../../evals/rubric.md).
