# Session Design Method: Specification

spec: 1.0

Status: normative. The key words MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are to be interpreted as described in RFC 2119 and RFC 8174 when, and only when, they appear in capitals.

## 1. Scope

The Session Design Method turns a speaker's inventory and optional conference material into a conference-session design (positioning, personas, one claim, title and abstract, simulated persona review) in an iterative loop where a finding is routed back to the phase it implicates. This document defines the method independent of any implementation: inputs, phases, gates, routing, modes, reliability, honesty and the result contract. Implementations are checked by the conformance suite in `conformance/`, which runs against an adapter (section 4).

The specification version (`spec: 1.0`) and an implementation version are independent. Both appear in the run report (SDM-001).

## 2. Terms

- Run: one invocation with one `args` object, producing one result.
- Phase: P1 forensics of the prior programme, P2 CfP mining, P3 why-now and differentiation, P4 personas and exit state, P5 pre-mortem, P6 single claim, P7 load-bearing and coherence (including the instruction stress test), P8 structure and timing, P8¾ deck craft (machine-readable id `P8q`), P9 title and abstract, P10 simulated persona review. P0 (the speaker inventory) is input. P11 (dry-run plan) and publication are manual steps.
- Gate: a pass/fail decision with a reason. Gates are P2 facts (`p2-facts`), P3 why-now (`p3-why-now`), P6 claim (`p6-claim`), `evidence` and, in slice mode, `human`.
- Finding: a P10 review item with a severity (`low`, `medium`, `high`) and `routesToPhase`.
- Agent port: the only way the core reaches a model (section 4).

## 3. Conformance levels

Levels are cumulative. Each requirement below carries its level in brackets.

- Core: input handling, phases and modes, reliability, caps, read-only behaviour, error messages, decision log.
- Gates: Core plus gates, honesty, feedback routing, frozen artifacts, budget guard and the autonomous gate.
- Full: Gates plus config contract and overrides, run report completeness, replay idempotence and the retro mode.

A claim of conformance names the level and the spec version, for example `Gates, spec 1.0`. An adapter that claims a level MUST support every MUST id of that level and of the levels below it; a conformance test for an id of the claimed level or a level below it fails, never skips, when `supports(id)` is false. Tests for ids of a higher, unclaimed level are reported as todo and do not count against the claim. Every MUST has an id `SDM-NNN` and at least one conformance test whose name contains that id in square brackets. The script `scripts/must-coverage.js` fails when a MUST has no test or a test names an unknown id.

## 4. Agent port and adapter

The core calls models only through `agent(call)`, which resolves to an object or to `null`. A call is `{ phase, kind, label, prompt, language, readOnly, rules? }` where `kind` is `generate`, `gate`, `review` or `retro`, and `readOnly` is `true`.

An adapter exposes `run(args, env)` and resolves to a result conforming to `schemas/result.schema.json`. `env` holds `agent`, an optional `budget` (`{ spent(): number, total: number }`), an optional `config` (`schemas/config.schema.json`), an optional `replay` flag and an optional `secrets` map that MUST NOT surface in any output, an optional `simulateCalls` integer and an optional `io` object. `simulateCalls` is a conformance hook: the adapter issues that many additional `generate` calls through the same capped path before phase P1, so ceilings can be tested by behaviour. `io` offers `write`, `send` and `publish` functions that an adapter MUST NOT call. An adapter also exposes `name`, `level`, `implementationVersion`, `limits` (`{ agentCallCap, sliceCaps }`) and `supports(mustId)`. The contract is in `conformance/adapter.js`.

## 5. Inputs

`args` conforms to `schemas/args.schema.json`. All fields are optional except that a run without `speakerInventory` is flagged (SDM-002). `mode` is omitted or one of `submission`, `delivery`, `slice`. The output language is the parameter `language` (default `en`); the method is language independent.

## 6. Phases, modes and routing

Phase order is P1, P2, P3, P4, P5, P6, P7, P8, P8¾, P9, P10. Revision routing uses the order P1, P3, P4, P5, P6, P7, P8, P8¾, P9 (P2 is never a routing target; a finding for P1 or P3 re-runs from P3).

- Default mode (no `mode`): P1 to P6, P7 review, P8 and P8¾ only on supplied material, P9, P10.
- `submission`: P1 to P6, P9, P10. P7, P8 and P8¾ never run.
- `delivery`: positioning is settled; P1 to P3 are skipped on the initial pass; P7, P8, P8¾ are generative.
- `slice`: raises the whole session to one depth per run (`dirt`, `cobblestone`, `asphalt`, `highway`), with a human gate before the next depth. Depths other than `highway` run the reduced phase list P4, P6, P7 (generating the increment) and, unless `guard` is false, P10 (guard review). Depth `highway` runs the delivery pass and then summarises it as an increment.

## 7. Normative requirements

### 7.1 Input and result

- **SDM-001** [Core] The result MUST conform to `result.schema.json`, MUST carry `spec` equal to `1.0`, and `runReport` MUST carry both `specVersion` (`1.0`) and a separate non-empty `implementationVersion`.
- **SDM-002** [Core] P0 is a human input and MUST NOT be produced by an agent call. A run without `speakerInventory` MUST add a warning with code `P0_MISSING` and MUST continue.
- **SDM-003** [Core] Phases MUST run in the order of section 6, and `runReport.phases` MUST list every phase the mode includes with a status; a phase with status `skipped` MUST state a reason.
- **SDM-004** [Core] In `submission` mode P7, P8 and P8¾ MUST NOT run, even when build material is supplied.
- **SDM-005** [Core] In `delivery` mode P1, P2 and P3 MUST NOT run on the initial pass, and P7, P8 and P8¾ MUST run.
- **SDM-006** [Core] Without a `mode`, P7 MUST run, P8 MUST run only when `minutePlanDraftText` is supplied and P8¾ MUST run only when `deckOutlineText` is supplied.
- **SDM-007** [Core] P1 MUST be skipped without `priorProgrammeText` and P2 without `cfpText`, each with a stated reason, and the run MUST continue.
- **SDM-008** [Core] In `slice` mode `result.increment` MUST be an object whose `depth` is one of the four depths; an unknown depth MUST fall back to `dirt` with a warning code `DEPTH_UNKNOWN`. In every other mode `result.increment` MUST be `null`.
- **SDM-009** [Core] Every agent call MUST carry `language` equal to `args.language`, or `en` when absent.
- **SDM-032** [Core] The decision log `result.decisions` MUST record every skipped phase, every dropped fact and every revision round with phase, decision and reason.

### 7.2 Reliability and safety

- **SDM-021** [Core] An agent that returns `null` MUST NOT break the run. The affected phase MUST have status `degraded` and `runReport.degradations` MUST contain an entry citing `SDM-021`.
- **SDM-022** [Core] When at least 5 agent calls have been made and 3 of the last 5 returned `null`, the run MUST stop with `abortedReason` equal to `CIRCUIT_BREAKER_OPEN` and MUST return the partial result, still schema valid.
- **SDM-023** [Core] The built-in ceiling is 60 agent calls per run (slice depths: `dirt` 6, `cobblestone` 12, `asphalt` 22, `highway` 60). Exceeding it MUST stop the run with `abortedReason` equal to `AGENT_CALL_CAP_EXCEEDED`, MUST make no further calls and MUST return the partial result.
- **SDM-024** [Core] `args.maxAgents` MUST be a positive integer, otherwise the run MUST fail with an error naming `args.maxAgents`. It MUST only tighten the ceiling; a larger value leaves the built-in ceiling in force. Exceeding a tightened ceiling MUST stop the run with `abortedReason` equal to `MAX_AGENTS_EXCEEDED`.
- **SDM-025** [Core] Every agent call MUST have `readOnly` equal to `true`. The workflow MUST NOT publish, send or write anything outside its result; an adapter MUST NOT call any function of `env.io`.
- **SDM-026** [Core] Errors for invalid input or config MUST name the offending field and state the cause and the action, for example `args.maxAgents must be a positive integer, got 0; supply a whole number of 1 or more`.

### 7.3 Gates, honesty and routing

- **SDM-010** [Gates] Facts graded `inferred` that are used in an argument MUST be confirmed or dropped by a `gate` call before use. Dropped facts MUST NOT remain in `outputs.P2.inferredFactsUsedInAnyArgument`. Gate `p2-facts` is `pass` when none were dropped and `fail` otherwise.
- **SDM-011** [Gates] When P3 reports `passesBothHalves` false, gate `p3-why-now` MUST be `fail` with a reason; the run MUST continue.
- **SDM-012** [Gates] A P6 claim that fails its gate MUST yield `claim` equal to `null` and gate `p6-claim` equal to `fail`; later phases MUST NOT receive that claim.
- **SDM-013** [Gates] Every entry of `result.gates` MUST conform to `gate-status.schema.json`. A failing gate MUST NOT be reported as `pass`; a gate whose agent answer is missing MUST be reported as `open`.
- **SDM-014** [Gates] Every provenance entry MUST carry a `sourceId` or a marking `[OPINION]` or `[HYPOTHESIS]`; otherwise gate `evidence` MUST be `fail`.
- **SDM-015** [Gates] A placeholder `[EVIDENCE NEEDED` in any phase output MUST make gate `evidence` `fail`, and the implementation MUST NOT replace it with invented content.
- **SDM-016** [Gates] When `evidenceText` is supplied, every provenance `sourceId` MUST occur in it, matched with the evidence id pattern (default `^EV-[0-9]+$`, overridable in config); an unknown id MUST make gate `evidence` `fail`.
- **SDM-017** [Gates] A finding is actionable when its severity is not `low` and `routesToPhase` is not `none` or `P11`. The earliest implicated phase in routing order MUST be re-run together with every later phase and P10.
- **SDM-018** [Gates] A run MUST NOT have more than one revision round (`revisionRounds` 0 or 1). Findings still actionable afterwards MUST be listed in `unresolvedFindings`.
- **SDM-019** [Gates] With `frozenArtifacts`, `claim` freezes P6, `title` and `abstract` freeze P9 and `minutePlan` freezes P8; a frozen phase MUST NOT be regenerated, and when every actionable finding routes to a frozen phase no revision round MUST run.
- **SDM-020** [Gates] When `env.budget.spent() / env.budget.total` exceeds 0.8 no revision round MUST start, and the decision log MUST record why.
- **SDM-029** [Gates] With `autonomous` true in slice mode, `humanGate.required` MUST be false only when all hold: depth is `dirt` or `cobblestone`; `engagement` is stated; `pendingYou` is an empty array; no gate is `fail` or `open`; the run was not aborted. Otherwise it MUST be true with a non-empty `reasons` list. Outside slice mode `autonomous` MUST be ignored and no `humanGate` produced.

### 7.4 Config, report and retro

- **SDM-027** [Full] Brand rules MUST come from config only. Without config no agent call carries `rules`; with `config.brandRules` every generating call carries them. Config MUST validate against `config.schema.json`, and an invalid config MUST fail with an error naming the offending path.
- **SDM-028** [Full] An instance MUST be able to override language and the evidence id pattern through config without any change to the core.
- **SDM-030** [Full] `runReport` MUST carry a `runId` derived from the canonical `args`, a `calls` count equal to the agent calls made, and `tokens`, `cost` and `durationMs` as numbers or `null`. Values from `env.secrets` MUST NOT appear anywhere in the result.
- **SDM-031** [Full] With `env.replay` and identical `args` and recorded agent answers, the canonical JSON of two results MUST be byte identical (`durationMs` is `null` in replay).
- **SDM-033** [Full] With `args.postDeliveryReport` P1 to P10 MUST NOT run and exactly one `retro` call MUST be made; a malformed `args.priorRun` MUST be ignored with a warning code `PRIORRUN_MALFORMED`.

## 8. Non-normative notes

- The method does not publish; publication and P0 are the speaker's steps.
- Compatibility, public API and versioning rules are in `COMPATIBILITY.md`.
