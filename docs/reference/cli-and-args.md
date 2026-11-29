# Reference: commands, arguments and result

This page is named `cli-and-args` for its npm scripts; the method itself has no command line. Run it from a host or the Node runner ([use it on your own talk](../how-to/use-on-your-own-talk.md)). In `slice` mode `depth` picks how much of the design runs: `dirt` (smallest, at most 6 calls) up to `highway` (the full delivery pass).

The method is a library with adapters, not a standalone command. This page lists the npm scripts and the shape of the input and output. Normative definitions are in [the specification](../../spec/SPEC.md) and the JSON schemas in `schemas/`; where this page and a schema differ, the schema wins.

## npm scripts

| Script | What it does |
|---|---|
| `npm run build` | Bundle `src/` into `dist/`. |
| `npm test` | Build, then run `tests/**/*.test.js`. |
| `npm run gates` | Typecheck, lint, dependency rules, dead-code check, architecture check, test count, tests and property tests. |
| `npm run gates:full` | `gates` plus mutation testing and the must-fail proofs. |
| `npm run conformance` | Conformance suite against the default stub adapter. |
| `npm run conformance:all` | Conformance suite against both bundled adapters. |
| `npm run must-coverage` | Fail when a MUST has no test or a test names an unknown id. |
| `npm run lock-check` | Fail when a locked file differs from `conformance/LOCK`. |
| `npm run must-fail`, `must-fail:gates`, `must-fail:adapters` | Prove that checks fail when the thing they guard is broken. |
| `npm run evals:replay`, `evals:ratchet`, `evals:diff`, `evals:calibrate` | Offline evals, see [how to run the evals](../how-to/run-evals.md). |
| `npm run docs:links`, `docs:sections`, `docs:quickstart`, `docs:test` | Documentation checks. |

## Arguments (`args`)

Schema: `schemas/args.schema.json`. All fields are optional, but a run without `speakerInventory` carries the warning `P0_MISSING`. P0 is always a human answer, never an agent step.

| Field | Purpose |
|---|---|
| `speakerInventory` | Text or an object with `deepExpertise`, `credentialsAndCommunityStanding`, `firstHandStories`, `priorSessionInventory`, `deliveryMethodologyInHabitualUse`, `assetsAndAccess`, `constraints`, `businessSituation`, `ipHygiene`. |
| `mode` | Omitted, `submission`, `delivery` or `slice`. |
| `depth`, `priorIncrement`, `cutBlocks`, `contentMinutes`, `slotMinutes`, `guard`, `arcText`, `audienceRoles`, `coreSentence` | `slice` mode. |
| `conferenceName`, `format`, `eventDate`, `multipleSubmissions`, `hasLiveDemo` | Context about the session. |
| `cfpText`, `priorProgrammeText` | Material for P2 and P1; each phase is skipped, with a stated reason, when its material is absent. |
| `exerciseInstructionsText`, `minutePlanDraftText`, `deckOutlineText`, `sessionConceptText`, `existingDraft` | Build material for P7, P8 and P8¾. |
| `evidenceText` | Evidence register text; provenance ids are checked against it. |
| `evidenceMining`, `audienceContext`, `sourceStatus`, `evidenceGaps`, `approvedSources`, `candidateSources`, `libraryRoot`, `lenses` | Evidence mining in `slice` mode. |
| `frozenArtifacts` | Phases whose output must not be regenerated: `claim`, `title`, `abstract`, `minutePlan`. |
| `priorRun`, `postDeliveryReport` | Retro mode: one `retro` call, no phases. `priorRun.versionRef` names the deck folder or commit the predictions belong to; `postDeliveryReport` may carry `observedAudience` (role to count), `qaAsked` (questions or a count), `minutesActual` and `versionRef`. |
| `conceptRanks` | `slice` mode: `[{ concept, rank, blockIds }]`. Adds the mechanical check `weight-vs-minutes`: every rank 1 concept needs at least a fifth of the net minutes. |
| `lessons` | `slice` mode: `[{ id, rule, check, pattern }]` with `check` of `grep` or `lens`. A `lens` lesson becomes a judged guard check `lesson-<id>` that must quote a line; a `grep` lesson is for your own checker and is not run by the guard. |
| `assumptions`, `clientConsulted`, `assumptionResults` | The assumption register in `slice` mode: `assumptions: false` switches it off, `clientConsulted: true` says the client was asked (the autonomous gate needs it), and `assumptionResults` feeds back tested or refuted assumptions as `[{ id, status, evidence }]`. |
| `autonomous`, `engagement`, `pendingYou` | Inputs of the autonomous gate in `slice` mode. `pendingYou` is a required array (empty when nothing waits on the speaker); each item is `{ kind, note }` and blocks the gate. |
| `maxAgents` | Positive integer; tightens the agent-call ceiling. |
| `language` | Output language, default `en`. |

An invalid field fails with an error that names the field, the cause and the action, for example `args.maxAgents must be a positive integer, got 0; supply a whole number of 1 or more`.

### Depth levels

`slice` mode raises a session to one depth per run: `dirt`, `cobblestone`, `asphalt`, `highway`. The depth idea applies dimensional planning, presented by Koen Van Exem and Walter Hesius at XP Days Benelux 2007; this repository reuses the idea, not their text. Per-run call ceilings: `dirt` 6, `cobblestone` 12, `asphalt` 22.

## Modes

| Mode | Phases that run |
|---|---|
| none | P1 to P6, P7 as review, P8 and P8¾ only on supplied material, P9, P10. |
| `submission` | P1 to P6, P9, P10. P7, P8, P8¾ never run. |
| `delivery` | P1 to P3 skipped on the first pass; P7, P8, P8¾ generate. |
| `slice` | One depth per run with a human gate before the next. |

## Result

Schema: `schemas/result.schema.json`. Fields: `spec`, `mode`, `claim`, `outputs`, `gates`, `decisions`, `provenance`, `warnings`, `revisionRounds`, `unresolvedFindings`, `increment`, `humanGate`, `abortedReason` and `runReport`. `runReport` carries `specVersion`, a separate `implementationVersion`, a `runId` derived from the canonical `args`, the call count, per-phase status and degradations.

Abort reasons: `CIRCUIT_BREAKER_OPEN`, `AGENT_CALL_CAP_EXCEEDED`, `MAX_AGENTS_EXCEEDED`. An aborted run still returns a valid partial result.

## Phase ids

P1 prior programme, P2 CfP mining, P3 why-now and differentiation, P4 personas and exit state, P5 pre-mortem, P6 single claim, P7 load-bearing and coherence, P8 structure and timing, P8¾ deck craft (machine id `P8q`), P9 title and abstract, P10 simulated persona review. P0 (the speaker inventory) is input; P11 (dry-run plan) and publication are manual.

See also [gates](gates.md) and [levels](levels.md).
