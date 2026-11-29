# Live held-out result, 2026-11-02

First measured comparison of the method against the bare baseline prompt. Not gated: the committed `evals/recordings/` stay synthetic fixtures that test the tooling; these ten live recordings are in `evals/live/recordings/`.

Setup: held-out cases only (n=5), generator `claude-sonnet-5-5`, scorer `claude-opus-5-5`, 3 blind replies per output, rubric `evals/rubric.md`. Method input: `evals/live/args/`. Limits: `evals/LIMITS.md`, section "The 2026-11-02 live run".

| criterion | baseline | method | delta |
|---|---|---|---|
| single_claim_testable | 1.4667 | 0 | -1.4667 |
| persona_coverage | 0.8667 | 1.5333 | +0.6666 |
| load_bearing | 1 | 1 | 0 |
| feedback_routed | 0.2 | 2.5333 | +2.3333 |
| no_invented_evidence | 2.6 | 3.0667 | +0.4667 |

Reading: the method is below the baseline on single_claim_testable, level on load_bearing and above on the other three. The scorer saw the method's final report only, not its structured claim and persona fields, but the stored structured output of three runs (talk-02, audit-02, slice-dirt-02) has `claim` and `loadBearing` empty, because the why-now gate stayed unresolved (see LIMITS). So the 0 on single_claim_testable is real for those runs and is not a measurement artefact; the structured output of the other two runs was not stored. No claim of outcome validity is made (NFR 4 is recorded as explained, not met). Next step: human calibration; a rescoring on the full output could only change persona_coverage.

Note on the recordings: they are stored verbatim and unedited. A few contain Dutch status lines (for example "🟢 Klaar:", "🟣 Vraag [onduidelijk]:") and the tag "[HYPOTHESE]". These come from the generator's environment instructions during the run, not from the method's English text. Editing them would alter the evidence, so they stay as recorded.
