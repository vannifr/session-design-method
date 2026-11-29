# Cost estimate of live runs

Estimates first, then one measured live run (2026-11-02, held-out set, below). Prices are not stated because they depend on the provider price list at run time; calls are counted from the method's own ceiling.

Per case:

- Method arm: at most 60 generator calls (the built-in agent-call ceiling, SDM-023); a full run typically stays below that, slice `dirt` at most 6.
- Baseline arm: 1 generator call.
- Scoring: 3 scorer calls per arm, so 6 scorer calls per case.

| Run | Cases | Generator calls (max) | Scorer calls | Total (max) | Models |
|---|---|---|---|---|---|
| Demo run, method only | 1 | 60 | 3 | 63 | 1 generator, 1 scorer |
| Baseline run on the tune set | 5 | 5 | 15 | 20 | 1 generator, 1 scorer |
| Method run on the tune set | 5 | 300 | 15 | 315 | 1 generator, 1 scorer |
| Held-out set, both arms | 5 | 305 | 30 | 335 | 1 generator, 1 scorer |
| Full live run, all 10 cases, both arms | 10 | 610 | 60 | 670 | 1 generator, 1 scorer |

The generator and the scorer must be different models. A demo run plus one baseline run on the tune set is about 83 calls at most; the method runs needed for a real comparison push the total past 300 calls on a large model. That is more than a small run, so none was started. Command and procedure: `LIVE.md`.

## Measured: held-out live run, 2026-11-02

Generator `claude-sonnet-5-5`, scorer `claude-opus-5-5`, 3 scorer replies per output, blind to the arm. Token counts are the subagent totals reported by the Workflow tool, rounded.

| Case | Mode | Method agents | Method tokens | Baseline tokens |
|---|---|---|---|---|
| talk-02 | submission | 38 | about 1.27M | about 0.03M |
| workshop-02 | submission | 38 | about 1.26M | about 0.03M |
| audit-02 | submission (audit) | 34 | about 1.12M | about 0.03M |
| slice-dirt-02 | slice | 4 | about 0.07M | about 0.03M |
| delivery-retro-02 | delivery | 2 | about 0.06M | about 0.03M |

Scoring: 30 scorer replies, about 1.1M tokens in total. The whole live run took about 5.0M tokens. A full submission run costs about 1.1 to 1.3M tokens, roughly 40 times a bare baseline call. The earlier call-count estimate was right on calls (34 to 38, below the ceiling of 60) and too low on tokens per call.
