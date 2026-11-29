# Demo: a conference talk, played back from a recording

Fictional demo, not real data.

Everything here is invented: the speaker (Alex Example), the conference (Example Conf), the company, the audience, the pilot and every number. No real person, client, event, brand, talk or evidence is used or paraphrased. Figures are marked `[ILLUSTRATIVE]`; there is no real claim and no source reference.

## What this is, and what it is not

- The recordings in `recording.first.json` and `recording.revised.json` are **hand-written** and marked `"synthetic": true`. No model produced them. No live run was made and no tokens were spent.
- Replay feeds the recorded answers to the real method code (`adapters/node-runner` over `dist/lib.cjs`) in place of a model. The method code itself runs: phase order, retries, gates, revision routing, result assembly.
- This proves that the input validates against `schemas/args.schema.json`, that the result validates against `schemas/result.schema.json`, and that replay reproduces `expected/result.*.json` byte for byte.
- This does **not** prove the method produces good sessions, and it says nothing about how a model behaves. The answers, including the failing gate in the first run, are constructed to illustrate the flow. Quality claims come only from the live baseline difference described in `evals/LIMITS.md`.
- Model: none. Recorded on 2026-10-30. The date is the day the demo was written, not the day a model ran.

## Before and after, in plain words

Both runs use the same speaker, conference and call for proposals. Only the speaker's own material changes. [ILLUSTRATIVE] figures below are invented.

| | First run | Revised run |
|---|---|---|
| What the speaker supplied | Slides with a live poll, one lightning talk. No story from their own work. | The same, plus one first-hand story: a one-page team agreement that expires after one month unless renewed, tried in an invented pilot of [ILLUSTRATIVE] 12 hires. |
| Why-now gate (`p3-why-now`) | Failed: the only differentiator is "an engaging, interactive delivery with a live poll", and general onboarding tips will be common knowledge within three years. | Passed: a first-hand pilot and a commitment mechanism set the talk apart. |
| Claim (the one sentence the talk defends) | "Remote onboarding fails because teams skip the agreements that newcomers cannot ask for." | "An onboarding agreement that expires after one month teaches a remote newcomer more than a handbook does." |
| What the speaker reads at the end | Title "Remote Onboarding Without the Guesswork", abstract "An engaging look at how remote teams can onboard people well, with a live poll and practical tips." One unresolved high-severity finding: "Nothing separates this from the other onboarding talks except delivery style." | Title "Agreements That Expire: A Remote Onboarding Pilot", abstract cutting repeated basic questions from [ILLUSTRATIVE] 22 to [ILLUSTRATIVE] 9 per hire, with a template and a checklist to take away. No unresolved findings. |
| Calls to the model | 22 | 10 |

In short: the first run tells the speaker, in plain terms, that the idea is generic and what to add; the revised run shows what the output looks like once that material exists. This is synthetic and not evidence of quality: the answers, including the failing gate, were written by hand to illustrate the flow.

## Why this topic

Team agreements for remote onboarding is a neutral workplace theme with no tie to any real talk topic or client domain, so nothing in it can resemble real work.

## The two runs

| | First run | Revised run |
|---|---|---|
| Input | `input.first.json` | `input.revised.json` |
| Shortfall | No first-hand story, no commitment mechanism; the only differentiator is delivery style | Adds a first-hand pilot and a mechanism: an agreement that expires after one month unless renewed |
| `p3-why-now` | fail | pass |
| `p6-claim`, `p2-facts`, `evidence` | pass | pass |
| Revision round | 1 (the review finding routes to P3; the input is unchanged, so P3 fails again) | 0 |
| Unresolved findings | 1 (high, routes to P3) | 0 |
| Calls | 22 | 10 |

The shortfall is constructed on purpose, so the run can show a gate finding it and the revision fixing it. It is a demonstration, not evidence of quality. A live run is capped at 60 calls (`evals/COST.md`); these recordings use fewer.

Compare the two outputs directly:

```
diff expected/result.first.json expected/result.revised.json
```

## Files

- `input.first.json`, `input.revised.json`: run input, valid against the args schema.
- `recording.first.json`, `recording.revised.json`: recorded agent answers, in call order.
- `expected/result.first.json`, `expected/result.revised.json`: results produced by replay.
- `replay.js`: plays a recording through the method and compares with `expected/`.

## Reproduce

Needs Node 18 or later. Build once, then replay:

```
npm run build
node examples/demo-conference-talk/replay.js
```

Exit code 0 means both replays equal `expected/` byte for byte. The `implementationVersion` inside a result is part of that comparison, so an adapter version change makes it differ; regenerate with `node examples/demo-conference-talk/replay.js --write` and review the diff.

Test, including schema validation, determinism, the notice and figure markers, and the leak gate with a planted term:

```
node --test tests/unit/demo-example.test.js
```

## Live run (not done)

A real run needs a person with provider access who approves the spend. Use the Workflow tool with the built bundle `dist/session-design-method.js` and the contents of `input.first.json` as `args`, then the same with `input.revised.json`. The generator and any scorer must be different models. To replace the recordings with live ones, record each agent answer in order in the same format with `"synthetic": false`, the model id and the date, then run `node examples/demo-conference-talk/replay.js --write`.
