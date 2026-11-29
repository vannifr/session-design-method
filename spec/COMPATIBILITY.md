# Compatibility

## Versions

- Specification: `spec: 1.0` (`spec/SPEC.md`). Semantic versioning: a breaking change to a MUST, a schema field or an id is a major version; a new optional field or a new optional requirement (SHOULD or MAY) is a minor version; the specification currently contains none; clarifications are patches.
- Implementation versions are independent of the specification version. Both appear in the run report.
- Conformance claims name level and spec version (`Core`, `Gates`, `Full`).

## Public API

Public (breaking changes only in a major version):

- `spec/SPEC.md` requirement ids `SDM-NNN` and their meaning.
- `schemas/args.schema.json`, `result.schema.json`, `gate-status.schema.json`, `config.schema.json`.
- The adapter contract in `conformance/adapter.js` (`run(args, env)`, `limits`, `supports`).
- The agent port call shape.

Internal (may change in any release): module layout, prompt text, the order of agent calls inside a phase, helper functions, log wording.

## Result mapping

The bundled core returns flat phase keys (`forensics`, `cfpMining`, `whyNow`, `personas`, `premortem`, `claim`, `loadBearing`, `titleAbstract`, `personaReviews`, `unresolvedFindings`, `increment`, `abortedReason`, `agentUsage`). The spec result nests phase output under `outputs` and adds `gates`, `decisions`, `provenance`, `warnings` and `runReport`. An adapter performs this mapping; the flat keys are not part of the public API.

## Adapter behaviour

Both reference adapters (`adapters/workflow-tool`, `adapters/node-runner`) share `adapters/common/bridge.js`. The bridge translates the adapter contract and holds no spec logic of its own: phase planning, argument validation, call ceilings, gate statuses, the evidence gate, the decision log, the run report, the autonomous human gate and the result mapping live in `src/spec` and are exported through `dist/lib.cjs`. The adapters differ only in how the phases run: `workflow-tool` evaluates the bundle `dist/session-design-method.js` in a `vm` context with the Workflow-tool globals; `node-runner` calls `run` from the library directly and takes an `AgentRunner` port.

`supports(id)` is derived from the level tag of each id in `spec/SPEC.md`: it is true only when that level is at most the level the adapter claims. Both adapters claim `Full`.

Genuine adapter behaviour, kept in the bridge:

| MUST | Adapter behaviour | Why it is not in the core |
|---|---|---|
| SDM-009, SDM-025 | Every port call carries `language` and `readOnly: true`; the agent definition files grant `Read`, `Grep` and `Glob` only, exposed as `adapter.toolSet` | the port payload and the tool grant are the adapter contract |
| SDM-021 | A port answer of `undefined` is treated as `null` | translates the host's return value |
| SDM-023, SDM-024 | The `env.simulateCalls` hook issues placeholder calls before the run and reserves them against the ceiling; the ceiling arithmetic itself is in `src/spec/plan.ts` | test hook of the conformance contract, not a core feature |
| SDM-027 | `config.brandRules` is attached as `rules` to every generating call; config is validated against `schemas/config.schema.json` with `scripts/schema-lite.js` | config transport and the published schema are adapter-side |
| SDM-030 | `runId` is the first 16 hex characters of the SHA-256 of the canonical `args` | hashing needs a platform primitive that `src` may not import |
| SDM-008, SDM-012, SDM-029 | Slice mode: a P6 claim generation call and a P6 claim gate call are made before the bundle runs, because the bundled core takes the slice claim as input (`existingDraft.claim`) instead of generating it as spec section 6 requires for slice | closing the gap in the core would change the locked golden fixtures; tracked in the roadmap |
| SDM-017, SDM-018 | The bundle asks each persona reviewer separately; the bridge coalesces concurrent `P10 review` calls into one port call per round and gives the first caller the filled answer | keeps the spec call order (P10 once, then the earliest implicated phase) independent of the bundle's fan-out |
| SDM-019 | With `frozenArtifacts` and no draft value, `existingDraft` receives a `[frozen: ...]` placeholder so the bundle does not regenerate the frozen phase | the bundled core regenerates unless a draft value exists |
| SDM-018 | `unresolvedFindings` is deduplicated by finding text and routed phase | the bundled core lists a finding once per persona |
| SDM-001 to SDM-033 | `fill` completes an agent answer to its schema with neutral values; a missing boolean becomes `false`, and a gate whose verdict field is missing is reported `open` | the bundle expects complete shapes; a missing verdict must never read as pass |

The result mapping in `src/spec/result.ts` is unit-tested (`tests/unit/spec.test.js`) and in the mutation scope.

## Proof that the core does the work

`npm run must-fail:adapters` builds both adapters with a replaced core and runs the conformance suite:

- with a no-op core (the bundle step and every `src/spec` function replaced by empty behaviour) all 33 MUST ids fail;
- with only the bundle step replaced by `{}`, 25 ids fail; the 8 that still pass (SDM-001, 003, 008, 023, 026, 029, 030, 031) depend on `src/spec` alone, each with its reason in `scripts/noop-core-expect.json`.

The lists are checked in both directions, so a stale list fails the script.

## Term mapping

An adapter may map the markers and names of an earlier implementation to the spec forms; the spec uses only the English forms.

| Legacy form | Spec |
|---|---|
| opinion marker in another language | `[OPINION]` |
| hypothesis marker in another language | `[HYPOTHESIS]` |
| evidence placeholder prefix in another language | `[EVIDENCE NEEDED` |
| pending-owner field name in another language | `pendingYou` |
| `E`-style evidence ids | `^EV-[0-9]+$` by default, overridable through config |

## Platform matrix

| Component | Supported |
|---|---|
| Node | 18 or newer (conformance suite developed on 22) |
| Claude Code | the version range recorded per release in `CHANGELOG.md` |
| Schema dialect | JSON Schema 2020-12, validated in CI with Ajv (2020 build) and with the zero-dependency subset validator `scripts/schema-lite.js` |

## Deprecation

A deprecated MUST stays for one full major version, marked in `SPEC.md`, before removal.
