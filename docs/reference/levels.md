# Reference: conformance levels

Levels are cumulative. Each MUST in [the specification](../../spec/SPEC.md) carries its level in brackets and an id `SDM-NNN`.

| Level | Adds | MUST ids |
|---|---|---|
| Core | Input handling, phases and modes, reliability, caps, read-only behaviour, error messages, decision log. | SDM-001 to SDM-009, SDM-021 to SDM-026, SDM-032 |
| Gates | Core plus gates, honesty, feedback routing, frozen artifacts, budget guard, autonomous gate. | SDM-010 to SDM-020, SDM-029 |
| Full | Gates plus config contract and overrides, run report completeness, replay idempotence, retro mode. | SDM-027, SDM-028, SDM-030, SDM-031, SDM-033 |

The table is a summary; the specification is authoritative and `scripts/must-coverage.js` checks that every MUST has a test.

## Claiming a level

A claim names the level and the spec version, for example `Gates, spec 1.0`. The spec version and the implementation version are independent and both appear in the run report (SDM-001).

An adapter that claims a level supports every MUST of that level and below. Conformance tests for those ids fail, never skip, when `supports(id)` is false.

## Bundled adapters

Details, entry points and versions: [bundled adapters](adapters.md).

| Adapter | Level | Path |
|---|---|---|
| Workflow tool | Full | `adapters/workflow-tool` |
| Node runner | Full | `adapters/node-runner` |

Known gap behind the Full claim: in `slice` mode the bundled core takes the slice claim as input instead of generating it as the specification requires; the adapter bridge makes the claim and gate calls before the core runs (see the table in the compatibility notes).

Behaviour per MUST for each adapter is listed in [the compatibility notes](../../spec/COMPATIBILITY.md). Run both with `npm run conformance:all`. What a pass does and does not mean: [what conformance proves](../explanation/what-conformance-proves.md).
