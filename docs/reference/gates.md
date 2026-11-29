# Reference: gates

A gate is a pass or fail decision with a reason. Gates are pure functions of their input (see [ADR 0002](../adr/0002-pure-gates-and-routing.md)). Every entry of `result.gates` conforms to `schemas/gate-status.schema.json`: `id`, `phase`, `status` (`pass`, `fail`, `open` or `skipped`), `reason` and optionally the `mustId` it enforces. A failing gate is never reported as `pass`; a gate whose agent answer is missing is `open`.

## Gates

| Gate id | Phase | Passes when | On failure | MUST |
|---|---|---|---|---|
| `p2-facts` | P2 | No fact graded `inferred` was dropped; each inferred fact used in an argument is confirmed or dropped before use. | Dropped facts are removed from the argument inputs. | SDM-010 |
| `p3-why-now` | P3 | The why-now argument passes both halves (why this speaker, why now). | The run continues; a review finding can route back to P3. | SDM-011 |
| `p6-claim` | P6 | The single claim passes its test. | `claim` is `null` and later phases do not receive it. | SDM-012 |
| `evidence` | run | Every provenance entry has a `sourceId` or the marking `[OPINION]` or `[HYPOTHESIS]`; no `[EVIDENCE NEEDED` placeholder remains; with `evidenceText`, every `sourceId` occurs in it. | Gate is `fail`; the implementation does not fill the gap with invented content. | SDM-014, SDM-015, SDM-016 |
| `human` | run | Slice mode only: the autonomous gate decides whether a person must approve before the next depth. | `humanGate.required` is true with reasons. | SDM-029 |

## The autonomous gate

With `autonomous` true in `slice` mode, `humanGate.required` is false only when all hold: depth is `dirt` or `cobblestone`; `engagement` is stated; `pendingYou` is an empty array; no gate is `fail` or `open`; the run was not aborted. In every other case a person decides. Outside `slice` mode the flag is ignored.

## Revision routing

A finding from P10 has a severity (`low`, `medium`, `high`) and `routesToPhase`. It is actionable when the severity is not `low` and the target is not `none` or `P11`. The earliest implicated phase in routing order (P1, P3, P4, P5, P6, P7, P8, P8¾, P9) is re-run together with every later phase and P10. At most one revision round runs; findings still actionable afterwards are listed in `unresolvedFindings`. No round starts when more than 80% of the budget is spent, or when every actionable finding routes to a frozen artifact. Reasoning: [why feedback-edge routing](../explanation/feedback-edge-routing.md).

## Run-level safety limits

| Limit | Value | Stop reason |
|---|---|---|
| Agent calls per run | 60 (`dirt` 6, `cobblestone` 12, `asphalt` 22) | `AGENT_CALL_CAP_EXCEEDED` |
| Tightened ceiling from `args.maxAgents` | caller's value, never above the built-in one | `MAX_AGENTS_EXCEEDED` |
| Circuit breaker | 3 of the last 5 calls returned `null`, after at least 5 calls | `CIRCUIT_BREAKER_OPEN` |
| Revision rounds | 1 | none; remainder in `unresolvedFindings` |

Every limit returns a partial result that is still valid against the result schema. Each requirement has a conformance test; the full list is in [the specification](../../spec/SPEC.md) section 7.
