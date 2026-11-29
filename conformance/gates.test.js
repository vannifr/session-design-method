'use strict'

const assert = require('node:assert/strict')
const { run, assertValid, must, DEFAULT, BASE } = require('./helpers.js')

const gate = (result, id) => result.gates.find((g) => g.id === id)
const finding = (routesToPhase, severity = 'high') => ({ finding: `f-${routesToPhase}`, severity, routesToPhase })

function reviewScript(rounds) {
  let n = 0
  return (c) => {
    if (c.phase === 'P10' && c.kind === 'review') return { findings: rounds[Math.min(n++, rounds.length - 1)] }
    return DEFAULT
  }
}

const p2 = (facts, verdicts) => (c) => {
  if (c.phase === 'P2' && c.kind === 'generate') return { inferredFactsUsedInAnyArgument: facts }
  if (c.phase === 'P2' && c.kind === 'gate') return verdicts
  return DEFAULT
}

must('SDM-010', 'inferred facts are gated, dropped facts are removed and the gate reflects the outcome', async () => {
  const dropped = await run({ ...BASE, cfpText: 'c' }, { script: p2(['a', 'b'], { verdicts: [{ fact: 'a', verdict: 'confirmed' }, { fact: 'b', verdict: 'dropped' }] }) })
  assert.ok(dropped.calls.some((c) => c.phase === 'P2' && c.kind === 'gate'))
  assert.deepEqual(dropped.result.outputs.P2.inferredFactsUsedInAnyArgument, ['a'])
  assert.equal(gate(dropped.result, 'p2-facts').status, 'fail')
  const kept = await run({ ...BASE, cfpText: 'c' }, { script: p2(['a'], { verdicts: [{ fact: 'a', verdict: 'confirmed' }] }) })
  assert.equal(gate(kept.result, 'p2-facts').status, 'pass')
  assert.deepEqual(kept.result.outputs.P2.inferredFactsUsedInAnyArgument, ['a'])
})

must('SDM-011', 'a failing why-now check makes gate p3-why-now fail with a reason and the run continues', async () => {
  const { result, calls } = await run(BASE, { script: (c) => (c.phase === 'P3' ? { passesBothHalves: false, reason: 'not distinct' } : DEFAULT) })
  const g = gate(result, 'p3-why-now')
  assert.equal(g.status, 'fail')
  assert.ok(g.reason.length > 0)
  assert.ok(calls.some((c) => c.phase === 'P10'))
})

must('SDM-012', 'a failing claim gate nulls the claim and later phases do not receive it', async () => {
  const { result, calls } = await run(BASE, { script: (c) => (c.phase === 'P6' && c.kind === 'gate' ? { passesGate: false, reason: 'two claims' } : DEFAULT) })
  assert.equal(result.claim, null)
  assert.equal(gate(result, 'p6-claim').status, 'fail')
  const later = calls.filter((c) => ['P7', 'P8', 'P9', 'P10'].includes(c.phase))
  assert.ok(later.length > 0)
  assert.ok(later.every((c) => !JSON.stringify(c).includes('one claim')))
  const ok = await run(BASE)
  assert.equal(ok.result.claim, 'one claim')
  assert.equal(gate(ok.result, 'p6-claim').status, 'pass')
})

must('SDM-013', 'every gate entry is schema valid, failing gates are never pass and missing answers are open', async () => {
  const failing = await run(BASE, { script: (c) => (c.phase === 'P3' ? { passesBothHalves: false } : DEFAULT) })
  for (const g of failing.result.gates) assertValid(assert, 'gate-status.schema.json', g)
  assert.notEqual(gate(failing.result, 'p3-why-now').status, 'pass')
  const missing = await run(BASE, { script: (c) => (c.phase === 'P6' && c.kind === 'gate' ? null : DEFAULT) })
  assert.equal(gate(missing.result, 'p6-claim').status, 'open')
})

const withProv = (prov) => (c) => (c.phase === 'P6' && c.kind === 'generate' ? { claim: 'one claim', provenance: prov } : DEFAULT)

must('SDM-014', 'provenance without a source or marking fails the evidence gate', async () => {
  const bad = await run(BASE, { script: withProv([{ claim: 'x' }]) })
  assert.equal(gate(bad.result, 'evidence').status, 'fail')
  const ok = await run(BASE, { script: withProv([{ claim: 'x', sourceId: 'EV-1' }, { claim: 'y', marking: '[OPINION]' }]) })
  assert.equal(gate(ok.result, 'evidence').status, 'pass')
})

must('SDM-015', 'an EVIDENCE NEEDED placeholder fails the evidence gate and is not replaced', async () => {
  const marker = ['[EVIDENCE', 'NEEDED: figure]'].join(' ')
  const { result } = await run(BASE, { script: (c) => (c.phase === 'P7' ? { blocks: [{ text: marker }] } : DEFAULT) })
  assert.equal(gate(result, 'evidence').status, 'fail')
  assert.ok(JSON.stringify(result.outputs).includes(marker))
})

must('SDM-016', 'unknown source ids against evidenceText fail the gate, with a configurable id pattern', async () => {
  const args = { ...BASE, evidenceText: 'see EV-1 and EV-2' }
  const known = await run(args, { script: withProv([{ claim: 'x', sourceId: 'EV-2' }]) })
  assert.equal(gate(known.result, 'evidence').status, 'pass')
  const unknown = await run(args, { script: withProv([{ claim: 'x', sourceId: 'EV-9' }]) })
  assert.equal(gate(unknown.result, 'evidence').status, 'fail')
  const cfg = { evidence: { idPattern: '^SRC-[0-9]+$' } }
  const custom = await run({ ...BASE, evidenceText: 'SRC-4' }, { config: cfg, script: withProv([{ claim: 'x', sourceId: 'SRC-4' }]) })
  assert.equal(gate(custom.result, 'evidence').status, 'pass')
})

must('SDM-017', 'the earliest implicated phase and everything after it plus P10 re-run', async () => {
  const { result, calls } = await run(BASE, { script: reviewScript([[finding('P9'), finding('P7')], []]) })
  assert.equal(result.revisionRounds, 1)
  const idx = calls.findIndex((c) => c.phase === 'P10')
  const after = calls.slice(idx + 1).map((c) => c.phase)
  assert.ok(after.includes('P7') && after.includes('P9') && after.includes('P10'))
  assert.ok(!after.includes('P4') && !after.includes('P6'))
  const low = await run(BASE, { script: reviewScript([[finding('P6', 'low'), finding('none'), finding('P11')]]) })
  assert.equal(low.result.revisionRounds, 0)
  const early = await run(BASE, { script: reviewScript([[finding('P1')], []]) })
  const e = early.calls.slice(early.calls.findIndex((c) => c.phase === 'P10') + 1).map((c) => c.phase)
  assert.equal(e[0], 'P3')
  assert.ok(!e.includes('P2'))
})

must('SDM-018', 'at most one revision round and unresolved findings are listed', async () => {
  const { result } = await run(BASE, { script: reviewScript([[finding('P7')], [finding('P7')]]) })
  assert.equal(result.revisionRounds, 1)
  assert.equal(result.unresolvedFindings.length, 1)
  const clean = await run(BASE, { script: reviewScript([[finding('P7')], []]) })
  assert.equal(clean.result.unresolvedFindings.length, 0)
})

must('SDM-019', 'frozen artifacts are not regenerated and a revision is skipped when all findings are frozen', async () => {
  const frozen = { ...BASE, frozenArtifacts: ['claim'] }
  const only = await run(frozen, { script: reviewScript([[finding('P6')]]) })
  assert.equal(only.result.revisionRounds, 0)
  assert.ok(!only.calls.some((c) => c.phase === 'P6'))
  const mixed = await run(frozen, { script: reviewScript([[finding('P6'), finding('P7')], []]) })
  assert.equal(mixed.result.revisionRounds, 1)
  assert.ok(!mixed.calls.some((c) => c.phase === 'P6'))
  const title = await run({ ...BASE, frozenArtifacts: ['title'] }, { script: reviewScript([[finding('P9')]]) })
  assert.equal(title.result.revisionRounds, 0)
  assert.ok(!title.calls.some((c) => c.phase === 'P9' && c.kind === 'generate'))
})

must('SDM-020', 'a spent budget above 80 percent blocks the revision round and the log says why', async () => {
  const over = await run(BASE, { budget: { spent: () => 81, total: 100 }, script: reviewScript([[finding('P7')], []]) })
  assert.equal(over.result.revisionRounds, 0)
  assert.ok(over.result.decisions.some((d) => d.reason && /budget/i.test(d.reason)))
  const at = await run(BASE, { budget: { spent: () => 80, total: 100 }, script: reviewScript([[finding('P7')], []]) })
  assert.equal(at.result.revisionRounds, 1)
})

const slice = { ...BASE, mode: 'slice', depth: 'dirt', autonomous: true, engagement: 'booking', pendingYou: [] }

must('SDM-029', 'the autonomous gate opens only when every mechanical condition holds', async () => {
  const ok = await run(slice)
  assert.equal(ok.result.humanGate.required, false)
  const cases = [
    { ...slice, depth: 'asphalt' },
    { ...slice, engagement: undefined },
    { ...slice, pendingYou: undefined },
    { ...slice, pendingYou: [{ kind: 'quote', note: 'n' }] },
  ]
  for (const a of cases) {
    const { result } = await run(a)
    assert.equal(result.humanGate.required, true)
    assert.ok(result.humanGate.reasons.length > 0)
  }
  const failGate = await run(slice, { script: (c) => (c.phase === 'P6' && c.kind === 'gate' ? { passesGate: false } : DEFAULT) })
  assert.equal(failGate.result.humanGate.required, true)
  const aborted = await run({ ...slice, maxAgents: 1 })
  assert.equal(aborted.result.humanGate.required, true)
  const notSlice = await run({ ...slice, mode: 'submission' })
  assert.equal(notSlice.result.humanGate, undefined)
})
