'use strict'
const test = require('node:test')
const assert = require('node:assert')
const { lib } = require('./support')

const trace = (phase, kind, answer, extra) => ({ phase, kind, label: `${phase} ${kind}`, answer, ...extra })

function result(over) {
  const args = over.args || { speakerInventory: 'x' }
  const plan = lib.planRun(args, over.config || {})
  return lib.buildSpecResult({ args, plan, flat: over.flat || {}, seq: over.seq || [], calls: (over.seq || []).length, nulls: over.nulls || [], preClaim: null, abortedReason: over.abortedReason || null, budget: over.budget, implementationVersion: 'unit', runId: 'r', ...over.extra })
}

test('fill sets a missing boolean to false, never true', () => {
  const schema = { type: 'object', required: ['passesGate', 'reason'], properties: { passesGate: { type: 'boolean' }, reason: { type: 'string' } } }
  assert.deepStrictEqual(lib.fill(schema, {}), { passesGate: false, reason: '' })
  assert.deepStrictEqual(lib.fill({ type: 'boolean' }, undefined), false)
})

test('fill keeps given values, pads minItems and picks enum and const', () => {
  const schema = { type: 'object', required: ['k', 'tags', 'v'], properties: { k: { enum: ['a', 'b'] }, v: { const: 3 }, tags: { type: 'array', minItems: 2, items: { type: 'string' } } } }
  assert.deepStrictEqual(lib.fill(schema, { tags: ['x'] }), { tags: ['x', ''], k: 'a', v: 3 })
  assert.deepStrictEqual(lib.fill(schema, { k: 'b', v: 3, tags: ['x', 'y'] }), { k: 'b', v: 3, tags: ['x', 'y'] })
  assert.strictEqual(lib.fill(null, 5), 5)
})

test('a gate answer without a verdict is open, not pass and not fail', () => {
  const p6 = result({ args: { speakerInventory: 'x', mode: 'slice' }, seq: [trace('P6', 'gate', {}, { filled: { passesGate: false } })] })
  assert.strictEqual(p6.gates.find((g) => g.id === 'p6-claim').status, 'open')
  const p3 = result({ seq: [trace('P3', 'generate', { reason: 'x' })] })
  assert.strictEqual(p3.gates.find((g) => g.id === 'p3-why-now').status, 'open')
  const p2 = result({ seq: [trace('P2', 'generate', { inferredFactsUsedInAnyArgument: ['a'] }), trace('P2', 'gate', { verdicts: [{ fact: 'a' }] })] })
  assert.strictEqual(p2.gates.find((g) => g.id === 'p2-facts').status, 'open')
})

test('explicit verdicts map to pass and fail', () => {
  assert.strictEqual(result({ seq: [trace('P3', 'generate', { passesBothHalves: true })] }).gates[0].status, 'pass')
  assert.strictEqual(result({ seq: [trace('P3', 'generate', { passesBothHalves: false })] }).gates[0].status, 'fail')
  const p2 = result({ seq: [trace('P2', 'generate', { inferredFactsUsedInAnyArgument: ['a', 'b'] }), trace('P2', 'gate', { verdicts: [{ fact: 'a', verdict: 'confirmed' }, { fact: 'b', verdict: 'dropped' }] })] })
  assert.strictEqual(p2.gates.find((g) => g.id === 'p2-facts').status, 'fail')
  assert.deepStrictEqual(p2.outputs.P2.inferredFactsUsedInAnyArgument, ['a'])
})

test('the p2 fact gate reads the filled answer before the raw answer', () => {
  const p2 = result({ seq: [trace('P2', 'generate', { inferredFactsUsedInAnyArgument: ['a'] }), trace('P2', 'gate', {}, { filled: { verdicts: [{ fact: 'a', verdict: 'confirmed' }] } })] })
  assert.strictEqual(p2.gates.find((g) => g.id === 'p2-facts').status, 'pass')
})

test('planRun orders phases per mode and warns on a missing inventory', () => {
  assert.deepStrictEqual(lib.planRun({ mode: 'submission' }, {}).planned, ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P9', 'P10'])
  assert.deepStrictEqual(lib.planRun({ mode: 'slice', guard: false }, {}).planned, ['P4', 'P6', 'P7'])
  assert.deepStrictEqual(lib.planRun({ postDeliveryReport: {} }, {}).planned, [])
  const plan = lib.planRun({ mode: 'slice', depth: 'bogus' }, {})
  assert.strictEqual(plan.depth, 'dirt')
  assert.deepStrictEqual(plan.warnings.map((w) => w.code), ['DEPTH_UNKNOWN', 'P0_MISSING'])
  assert.strictEqual(plan.builtInCap, 6)
  assert.strictEqual(lib.planRun({ mode: 'slice', depth: 'highway' }, {}).builtInCap, 60)
})

test('planRun takes language and id pattern from config and falls back to defaults', () => {
  const plan = lib.planRun({ language: 'nl' }, { language: 'fr', evidence: { idPattern: '^X$' } })
  assert.strictEqual(plan.language, 'nl')
  assert.strictEqual(plan.idPattern, '^X$')
  assert.strictEqual(lib.planRun({}, { language: 'fr' }).language, 'fr')
  assert.strictEqual(lib.planRun({}, {}).language, 'en')
})

test('argument validation names the field, the cause and the action', () => {
  assert.throws(() => lib.validateSpecArgs({ maxAgents: 0 }), /args\.maxAgents must be a positive integer, got 0; supply/)
  assert.throws(() => lib.validateSpecArgs({ evidenceMining: true }), /args\.evidenceMining is only allowed in mode 'slice'; set/)
  assert.doesNotThrow(() => lib.validateSpecArgs({ maxAgents: 3, mode: 'slice', evidenceMining: true }))
})

test('call ceilings tighten, never loosen', () => {
  assert.strictEqual(lib.callLimit({ maxAgents: 100 }, 6), 6)
  assert.strictEqual(lib.callLimit({ maxAgents: 2 }, 6), 2)
  assert.strictEqual(lib.capAbortReason(2, { maxAgents: 2 }, 6), 'MAX_AGENTS_EXCEEDED')
  assert.strictEqual(lib.capAbortReason(6, {}, 6), 'AGENT_CALL_CAP_EXCEEDED')
  assert.strictEqual(lib.capAbortReason(1, { maxAgents: 2 }, 6), null)
  assert.strictEqual(lib.reserveCalls({}, 6, 0), undefined)
  assert.strictEqual(lib.reserveCalls({ maxAgents: 4 }, 6, 0), 4)
  assert.strictEqual(lib.reserveCalls({}, 6, 2), 4)
  assert.strictEqual(lib.reserveCalls({ maxAgents: 3 }, 6, 2), 3)
  assert.strictEqual(lib.simulatedCallCount(9, 6), 6)
  assert.strictEqual(lib.simulationExhaustsCap(6, 6), true)
  assert.strictEqual(lib.simulationExhaustsCap(0, 6), false)
  assert.strictEqual(lib.settleAbortReason('MAX_AGENTS_EXCEEDED', {}, 2, 6), 'AGENT_CALL_CAP_EXCEEDED')
  assert.strictEqual(lib.settleAbortReason('MAX_AGENTS_EXCEEDED', { maxAgents: 1 }, 2, 6), 'MAX_AGENTS_EXCEEDED')
})

test('frozen artifacts get placeholders only when no draft value exists', () => {
  assert.deepStrictEqual(lib.frozenDraft({}, ['claim'], null), { claim: '[frozen: no claim supplied]' })
  assert.deepStrictEqual(lib.frozenDraft({ existingDraft: { claim: 'c' } }, ['claim'], null), { claim: 'c' })
  assert.deepStrictEqual(lib.frozenDraft({}, ['title'], null), { title: '[frozen: no title supplied]', abstract: '[frozen: no abstract supplied]' })
  assert.deepStrictEqual(lib.frozenDraft({}, [], 'pre'), { claim: 'pre' })
})

test('the autonomous human gate follows the spec conditions', () => {
  const base = { speakerInventory: 'x', mode: 'slice', autonomous: true, engagement: 'cfp', pendingYou: [] }
  assert.strictEqual(result({ args: base }).humanGate.required, false)
  assert.ok(result({ args: { ...base, depth: 'asphalt' } }).humanGate.reasons.some((r) => /asphalt/.test(r)))
  assert.ok(result({ args: { ...base, pendingYou: ['q'] } }).humanGate.reasons.length > 0)
  assert.ok(result({ args: { ...base, engagement: undefined } }).humanGate.required)
  assert.ok(result({ args: base, abortedReason: 'MAX_AGENTS_EXCEEDED' }).humanGate.required)
  assert.strictEqual(result({ args: { ...base, autonomous: false } }).humanGate, undefined)
  assert.strictEqual(result({ args: { speakerInventory: 'x', autonomous: true } }).humanGate, undefined)
})

test('phase status covers skipped, ran, degraded and aborted', () => {
  const r = result({ args: { speakerInventory: 'x', mode: 'submission' }, seq: [trace('P3', 'generate', { passesBothHalves: true }), trace('P4', 'generate', null)], nulls: ['P4'] })
  const status = Object.fromEntries(r.runReport.phases.map((p) => [p.id, p.status]))
  assert.strictEqual(status.P1, 'skipped')
  assert.strictEqual(status.P3, 'ran')
  assert.strictEqual(status.P4, 'degraded')
  assert.strictEqual(status.P5, 'not-reached')
  assert.ok(r.decisions.some((d) => d.phase === 'P1' && d.decision === 'skipped' && d.reason))
  assert.deepStrictEqual(r.runReport.degradations.map((d) => d.mustId), ['SDM-021'])
  const aborted = result({ args: { speakerInventory: 'x', mode: 'submission' }, seq: [trace('P3', 'generate', {})], abortedReason: 'AGENT_CALL_CAP_EXCEEDED' })
  assert.strictEqual(aborted.runReport.phases.find((p) => p.id === 'P3').status, 'aborted')
  assert.strictEqual(aborted.abortedReason, 'AGENT_CALL_CAP_EXCEEDED')
})

test('evidence gate fails on unmarked claims, unknown ids and placeholders', () => {
  const ev = (o) => result({ args: { speakerInventory: 'x', evidenceText: 'EV-1 EV-2' }, seq: [trace('P4', 'generate', o)] }).gates.find((g) => g.id === 'evidence')
  assert.strictEqual(ev({ provenance: [{ claim: 'a', sourceId: 'EV-1' }] }).status, 'pass')
  assert.strictEqual(ev({ provenance: [{ claim: 'a', sourceId: 'EV-9' }] }).status, 'fail')
  assert.strictEqual(ev({ provenance: [{ claim: 'a' }] }).status, 'fail')
  assert.strictEqual(ev({ provenance: [{ claim: 'a', marking: '[OPINION]' }] }).status, 'pass')
  assert.strictEqual(ev({ note: '[EVIDENCE NEEDED: x]' }).status, 'fail')
})

test('unresolved findings are deduplicated and P8-three-quarters is normalised', () => {
  const f = { finding: 'a', severity: 'high', routesToPhase: 'P8¾' }
  const r = result({ flat: { unresolvedFindings: [f, { ...f }, { ...f, finding: 'b' }] } })
  assert.deepStrictEqual(r.unresolvedFindings.map((u) => [u.finding, u.routesToPhase]), [['a', 'P8q'], ['b', 'P8q']])
})

test('a revision round and a budget stop are recorded in the decision log', () => {
  const findings = { findings: [{ finding: 'x', severity: 'high', routesToPhase: 'P4' }] }
  const rev = result({ flat: { revisionRounds: 1 }, seq: [trace('P10', 'review', findings), trace('P4', 'generate', {})] })
  assert.ok(rev.decisions.some((d) => d.decision === 'revision round 1' && d.phase === 'P4'))
  const budget = { total: 100, spent: () => 90 }
  const stop = result({ seq: [trace('P10', 'review', findings)], budget })
  assert.ok(stop.decisions.some((d) => d.decision === 'no revision round' && /budget/.test(d.reason)))
  const frozen = result({ args: { speakerInventory: 'x', frozenArtifacts: ['claim'] }, seq: [trace('P10', 'review', { findings: [{ finding: 'x', severity: 'high', routesToPhase: 'P6' }] })] })
  assert.ok(frozen.decisions.some((d) => d.decision === 'no revision round' && /frozen/.test(d.reason)))
})

test('classify maps agent labels to phases and kinds', () => {
  assert.deepStrictEqual(lib.classify('P2 fact gate'), ['P2', 'gate'])
  assert.deepStrictEqual(lib.classify('P6 claim gate x'), ['P6', 'gate'])
  assert.deepStrictEqual(lib.classify('P8¾ deck outline generation'), ['P8q', 'generate'])
  assert.deepStrictEqual(lib.classify('P10 review: x'), ['P10', 'review'])
  assert.deepStrictEqual(lib.classify('Post-delivery retro'), ['P10', 'retro'])
  assert.deepStrictEqual(lib.classify('Slice arc guard'), ['P10', 'review'])
  assert.deepStrictEqual(lib.classify('Evidence verifier'), ['P7', 'review'])
  assert.deepStrictEqual(lib.classify('unknown'), ['P7', 'generate'])
})

test('classify covers every label family', () => {
  const table = [
    ['P1 speaker fit', 'P1', 'generate'],
    ['P2 fact gate', 'P2', 'gate'],
    ['P2 facts', 'P2', 'generate'],
    ['P3 gate check', 'P3', 'gate'],
    ['P3 why now', 'P3', 'generate'],
    ['P4 personas', 'P4', 'generate'],
    ['P5 jobs', 'P5', 'generate'],
    ['P6 claim gate', 'P6', 'gate'],
    ['P6 claim', 'P6', 'generate'],
    ['P7 outline', 'P7', 'generate'],
    ['P8¾ deck outline generation', 'P8q', 'generate'],
    ['P8¾ deck review', 'P8q', 'review'],
    ['P8 minute plan generation', 'P8', 'generate'],
    ['P8 minute plan review', 'P8', 'review'],
    ['P9 title + abstract', 'P9', 'generate'],
    ['P9 abstract review', 'P9', 'review'],
    ['P10 review round', 'P10', 'review'],
    ['Post-delivery retro', 'P10', 'retro'],
    ['Slice arc guard', 'P10', 'review'],
    ['Slice persona x', 'P10', 'review'],
    ['Slice exercise', 'P10', 'review'],
    ['Slice deck', 'P10', 'review'],
    ['Slice premortem', 'P10', 'review'],
    ['Slice something', 'P7', 'generate'],
    ['Evidence claim check', 'P7', 'review'],
    ['Evidence verifier', 'P7', 'review'],
    ['Evidence lens', 'P7', 'review'],
    ['Evidence mining', 'P7', 'generate'],
    ['unknown', 'P7', 'generate']
  ]
  for (const [label, phase, kind] of table) assert.deepStrictEqual(lib.classify(label), [phase, kind], label)
  assert.deepStrictEqual(lib.classify('x P1 a'), ['P7', 'generate'])
  assert.deepStrictEqual(lib.classify('x Slice a'), ['P7', 'generate'])
  assert.deepStrictEqual(lib.classify('x Evidence check'), ['P7', 'generate'])
})

test('fill handles nested objects, types and defaults', () => {
  assert.deepStrictEqual(lib.fill({ type: 'object', properties: { a: { type: 'string' } } }, {}), {})
  assert.deepStrictEqual(lib.fill({ type: 'object', required: ['a'], properties: { a: { type: 'object', required: ['b'], properties: { b: { type: 'integer', minimum: 4 } } } } }, undefined), { a: { b: 4 } })
  assert.deepStrictEqual(lib.fill({ type: ['null', 'string'] }, undefined), '')
  assert.strictEqual(lib.fill({ type: 'null' }, undefined), null)
  assert.strictEqual(lib.fill({ type: ['null'] }, undefined), null)
  assert.strictEqual(lib.fill({ type: 'number' }, undefined), 0)
  assert.strictEqual(lib.fill({ type: 'integer', minimum: 0 }, undefined), 0)
  assert.strictEqual(lib.fill({ type: 'integer', minimum: 2 }, undefined), 2)
  assert.deepStrictEqual(lib.fill({ type: 'array' }, undefined), [])
  assert.deepStrictEqual(lib.fill({ properties: {} }, undefined), {})
  assert.strictEqual(lib.fill({ type: 'string' }, undefined), '')
  assert.strictEqual(lib.fill({}, undefined), null)
  assert.strictEqual(lib.fill({ type: 'string' }, 'x'), 'x')
  assert.strictEqual(lib.fill({ type: 'boolean' }, true), true)
  assert.deepStrictEqual(lib.fill({ type: 'object' }, { a: 1 }), { a: 1 })
  assert.deepStrictEqual(lib.fill({ type: 'object', required: ['a'] }, {}), { a: null })
  assert.deepStrictEqual(lib.fill({ type: 'array', items: { type: 'object', required: ['x'], properties: { x: { type: 'boolean' } } } }, [{}, { x: true }]), [{ x: false }, { x: true }])
  assert.deepStrictEqual(lib.fill({ items: { type: 'string' } }, ['a']), ['a'])
  assert.deepStrictEqual(lib.fill({ type: 'object', properties: { a: { type: 'boolean' } } }, { a: undefined, b: 1 }), { a: undefined, b: 1 })
  assert.deepStrictEqual(lib.fill({ type: 'array', minItems: 1 }, []), [null])
  assert.deepStrictEqual(lib.fill({ type: 'array', items: { type: 'string' } }, 'no'), 'no')
  assert.deepStrictEqual(lib.fill({ type: 'object', required: ['a'] }, []), [])
})
