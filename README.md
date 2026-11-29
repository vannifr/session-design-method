# Session Design Method

**What:** a specification, reference implementation and conformance suite for designing a conference talk proposal in gated steps.
**For:** speakers and coaches who want an auditable design run, and engineers who want to embed or implement the method.
**Why:** a failed review is routed back to the step that caused it instead of patching the title, and the model may not invent evidence. It never publishes anything.
**Status:** version 0.x pre-release, one maintainer, no support promised, not a standard.
**Try it (2 minutes, no model, no cost):** `git clone https://github.com/vannifr/session-design-method.git && cd session-design-method && npm ci && npm run build && node examples/demo-conference-talk/replay.js`

In plain words: you give it what you know about a speaker and an audience, and it walks a talk proposal through fixed design steps. A simulated review checks the result, and a problem it finds is sent back to the step that caused it. It runs with an AI model but never publishes anything.

## What you get

A run returns a structured report: for each design step whether it passed or failed and why, the title and abstract candidates, the findings of the simulated review with the step each one points to, and a log of every decision. If a step fails (for example the why-now check, because the speaker gave no first-hand story), the report names it, you fix that input and run again. The [demo](examples/demo-conference-talk/README.md) shows a failing first run and the fixed second run side by side. A person decides what to submit.

Status: version 0.x, pre-release. The first tag is v0.1.0 (2026-11-29) and the interfaces may still change. The specification number `spec: 1.0` names the contract the 0.x releases implement; it is not a claim that the project is a finished 1.0 product. This is one author's method and specification. It is not a recognised standard, and no standards body has reviewed or endorsed it.

"Session Design Method" is a descriptive name for a method. It is not a registered trademark and no trademark right is claimed. Other methods may use similar words.

## Terms used below

- **Phase (P1 to P10):** one design step, for example P3 is the why-now check; all phases and their gates are listed in the [gate reference](docs/reference/gates.md).
- **Gate:** a check at the end of a phase that passes, fails or is reported as degraded.
- **Adapter:** the thin layer that connects the method to the program that actually calls an AI model (a "model runner"); two are included ([reference](docs/reference/adapters.md)).
- **Degraded:** a gate state meaning the step ran but a model call failed, so the result is partial and flagged rather than hidden.
- **Slice mode:** run only part of the design, at a chosen depth (`dirt`, `cobblestone`, `asphalt`, `highway`), for example to test one idea cheaply.
- **Workflow tool:** the Claude Code feature that runs a script of model calls; one of the two bundled adapters uses it.
- **Replay:** running the method on recorded model answers instead of a live model, so the output is the same every time.
- **Conformance suite:** the tests that decide whether an implementation follows the specification.

## Problem

Conference proposals are usually written as a straight line and fixed at the end: when a review says the session does not land, the title or abstract gets patched although the cause is upstream. Models make that worse by filling gaps with plausible but invented evidence.

## Who it is for

- Speakers and coaches who want a repeatable, auditable way to design or audit a talk or workshop proposal.
- Engineers who want to implement or embed the method against a published specification and test it with a conformance suite.
- Conference organisers and clients who want to know what such a design run delivers. You do not need a terminal to read the results; ask a developer or the speaker to run it and hand you the report, with the model calls and cost agreed beforehand.

## Two things it guarantees

- **It never publishes on its own.** Every model call is read-only. The speaker inventory is a human answer, never an agent step, and publication is a manual step.
- **It does not fill in missing evidence on its own.** A claim needs a source id or an explicit `[OPINION]` or `[HYPOTHESIS]` marking, and a missing source fails the evidence gate. The gate checks that a cited id appears in the evidence you supplied; it cannot check that the model quotes it correctly, so a human still checks the claims (see `docs/threat-model.md`).

## What it is not

- Not a quick proposal drafter: use a plain prompt for a first draft.
- Not a supported product for paid client delivery, and not for other domains: it designs conference sessions only, and one person maintains it with no support promised.
- Not a quality guarantee. It checks structure, honesty and safety, not whether a session is good (see [what conformance proves](docs/explanation/what-conformance-proves.md)).
- Not a hosted service, and not tied to one model or vendor.
- Not a source of evidence: it works with the evidence you supply.

## Compared with alternatives

| Alternative | Where this differs |
|---|---|
| A bare prompt | Adds phases, gates, bounded revision and a routed feedback loop, with machine-readable gate status and a decision log. Whether that beats a bare prompt is measured by a first live baseline comparison (five held-out cases, one generator, one scorer, no human calibration; see [`evals/live/RESULT.md`](evals/live/RESULT.md)): the method scored above the bare prompt on three criteria, level on one and below it on single_claim_testable. That is a mixed result, not evidence that the method improves sessions. |
| A template or checklist | Executable and testable; a failing gate is reported rather than left to the author's attention. Needs a model and a person to supply the inventory. |
| A general-purpose agent framework | Smaller and fixed in purpose, with caps, a circuit breaker and a conformance suite. Not extensible into other domains. |

## Installation

Needs Node 18 or later and a terminal (Node is the JavaScript runtime; `npm` installs the dependencies). Not a developer? Skip to [What you get](#what-you-get) and ask one to run it.

```sh
git clone https://github.com/vannifr/session-design-method.git
cd session-design-method
npm ci
npm run build
```

`npm ci` may report moderate advisories in the dev tooling (the eslint chain); `npm audit --omit=dev` reports 0, so nothing in the library itself is affected.

The package is not published to a registry yet. The method is a library with adapters, not a command line tool: there is no `session-design-method` command, you run the built bundle from a host (see [use it on your own talk](docs/how-to/use-on-your-own-talk.md)).

## Demo run

```sh
node examples/demo-conference-talk/replay.js
```

This replays recorded answers for a fictional talk through the real method code. No model is called and the output is the same every time (compare it byte for byte with the stored result). Open `examples/demo-conference-talk/expected/result.revised.json` to see the full report. The step-by-step version, which CI runs literally, is the [quickstart](docs/tutorials/quickstart.md).

## Documentation

Start at [docs/README.md](docs/README.md): tutorial, how-to guides, reference and explanation. The normative text is [spec/SPEC.md](spec/SPEC.md). Privacy and data flow: [docs/privacy.md](docs/privacy.md). Threat model: [docs/threat-model.md](docs/threat-model.md). Plans: [ROADMAP.md](ROADMAP.md).

## Checks

The library, the conformance suite and the runtime tests (`npm run test:runtime`) run on Node 18, 20 and 22 (the CI matrix). `npm test` and `npm run gates` need Node 22, because dependency-cruiser and some linters require a newer Node; `gates` also needs Python 3, on Linux or macOS. See [CONTRIBUTING.md](CONTRIBUTING.md) for which check to run when. The leak check needs the maintainer's private terms list (`LEAKGATE_TERMS`, a file path); without it `scripts/leakgate.py` exits with an error, so run the other gates separately.

```sh
npm test
npm run gates
npm run conformance:all
```

## Status

Version 0.x.

| Part | Stability |
|---|---|
| `spec/SPEC.md` (`spec: 1.0`), `schemas/`, `conformance/` | Locked; a MUST changes only in a major version ([compatibility](spec/COMPATIBILITY.md)) |
| Adapters and the `src/` API | Pre-release, may change in 0.x |
| `slice` mode | Known gap against the spec (the core takes the claim as input) |
| Evals and the live baseline | Experimental, five cases, mixed result |

Specification `spec: 1.0` and the bundled adapters (the Claude Code Workflow tool and a plain Node runner) claim the Full level of the suite in this repository, with one known gap: in `slice` mode the bundled core takes the slice claim as input instead of generating it as the specification requires, and the adapter bridge covers that (see [compatibility](spec/COMPATIBILITY.md)). No external user exists yet. The depth levels of the `slice` mode apply an idea from dimensional planning; attribution is in [NOTICE.md](NOTICE.md).

## Limits

The offline evals use synthetic recordings and show that the tooling works, not that the method improves sessions. The only live comparison so far is five held-out cases and is mixed: the method scored 0 against 1.47 for the bare prompt on single_claim_testable (a difference of -1.47; see [evals/live/RESULT.md](evals/live/RESULT.md)). Read [the limits of the evals](evals/LIMITS.md) before quoting any number.

## Licences

- Code: Apache-2.0 (see [LICENSE](LICENSE)).
- Specification, schemas and documentation: CC BY 4.0 (see [LICENSES/](LICENSES/)).

Per-file licences are in `REUSE.toml`. Governance and contribution policy: [GOVERNANCE.md](GOVERNANCE.md), [CONTRIBUTING.md](CONTRIBUTING.md); the direction of the project is in [ROADMAP.md](ROADMAP.md). Security reports: [SECURITY.md](SECURITY.md).
