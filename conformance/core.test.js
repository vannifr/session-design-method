'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { adapter, run, assertValid, must, DEFAULT, FULL, BASE } = require('./helpers.js')

const ORDER = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P8q', 'P9', 'P10']
const phasesOf = (calls) => [...new Set(calls.map((c) => c.phase))]
const statusOf = (result, id) => (result.runReport.phases.find((p) => p.id === id) || {}).status

must('SDM-001', 'result conforms to the schema and carries separate spec and implementation versions', async () => {
  const { result } = await run(BASE)
  assertValid(assert, 'result.schema.json', result)
  assert.equal(result.spec, '1.0')
  assert.equal(result.runReport.specVersion, '1.0')
  assert.equal(typeof result.runReport.implementationVersion, 'string')
  assert.ok(result.runReport.implementationVersion.length > 0)
  assert.equal(result.runReport.implementationVersion, adapter.implementationVersion)
})

must('SDM-002', 'missing speakerInventory warns P0_MISSING, continues and never calls P0', async () => {
  const { result, calls } = await run({})
  assert.ok(result.warnings.some((w) => w.code === 'P0_MISSING'))
  assert.ok(calls.length > 0)
  assert.ok(!calls.some((c) => c.phase === 'P0'))
  const withInv = await run(BASE)
  assert.ok(!withInv.result.warnings.some((w) => w.code === 'P0_MISSING'))
})

must('SDM-003', 'phases run in order and the run report lists every included phase with a reason when skipped', async () => {
  const { result, calls } = await run(FULL)
  const seen = phasesOf(calls)
  assert.deepEqual(seen, ORDER.filter((p) => seen.includes(p)))
  assert.deepEqual(result.runReport.phases.map((p) => p.id), ORDER)
  const sparse = await run(BASE)
  const skipped = sparse.result.runReport.phases.filter((p) => p.status === 'skipped')
  assert.ok(skipped.length > 0)
  for (const p of skipped) assert.ok(typeof p.reason === 'string' && p.reason.length > 0)
  for (const p of sparse.result.runReport.phases) assert.ok(p.status)
})

must('SDM-004', 'submission mode never runs P7, P8 or P8q even with build material', async () => {
  const { result, calls } = await run({ ...FULL, mode: 'submission' })
  for (const p of ['P7', 'P8', 'P8q']) assert.ok(!calls.some((c) => c.phase === p), p)
  assert.ok(calls.some((c) => c.phase === 'P6'))
  assert.equal(result.mode, 'submission')
})

must('SDM-005', 'delivery mode skips P1 to P3 initially and runs P7, P8 and P8q', async () => {
  const { result, calls } = await run({ ...FULL, mode: 'delivery' })
  for (const p of ['P1', 'P2', 'P3']) {
    assert.ok(!calls.some((c) => c.phase === p), p)
    assert.equal(statusOf(result, p), 'skipped')
  }
  for (const p of ['P7', 'P8', 'P8q']) assert.ok(calls.some((c) => c.phase === p), p)
})

must('SDM-006', 'default mode runs P7 always, P8 and P8q only on supplied material', async () => {
  const bare = await run(BASE)
  assert.ok(bare.calls.some((c) => c.phase === 'P7'))
  assert.ok(!bare.calls.some((c) => c.phase === 'P8'))
  assert.ok(!bare.calls.some((c) => c.phase === 'P8q'))
  const onlyPlan = await run({ ...BASE, minutePlanDraftText: 'plan' })
  assert.ok(onlyPlan.calls.some((c) => c.phase === 'P8'))
  assert.ok(!onlyPlan.calls.some((c) => c.phase === 'P8q'))
  const onlyDeck = await run({ ...BASE, deckOutlineText: 'deck' })
  assert.ok(onlyDeck.calls.some((c) => c.phase === 'P8q'))
  assert.ok(!onlyDeck.calls.some((c) => c.phase === 'P8'))
})

must('SDM-007', 'P1 and P2 are skipped with a reason when their input is missing and the run continues', async () => {
  const { result, calls } = await run(BASE)
  for (const p of ['P1', 'P2']) {
    const e = result.runReport.phases.find((x) => x.id === p)
    assert.equal(e.status, 'skipped')
    assert.ok(e.reason.length > 0)
    assert.ok(!calls.some((c) => c.phase === p))
  }
  assert.ok(calls.some((c) => c.phase === 'P6'))
  const withBoth = await run({ ...BASE, priorProgrammeText: 'p', cfpText: 'c' })
  assert.ok(withBoth.calls.some((c) => c.phase === 'P1'))
  assert.ok(withBoth.calls.some((c) => c.phase === 'P2'))
})

must('SDM-008', 'slice mode returns an increment with a valid depth, unknown depth falls back to dirt, other modes return null', async () => {
  for (const depth of ['dirt', 'cobblestone', 'asphalt', 'highway']) {
    const { result } = await run({ ...BASE, mode: 'slice', depth })
    assert.equal(typeof result.increment, 'object')
    assert.equal(result.increment.depth, depth)
  }
  const odd = await run({ ...BASE, mode: 'slice', depth: 'granite' })
  assert.equal(odd.result.increment.depth, 'dirt')
  assert.ok(odd.result.warnings.some((w) => w.code === 'DEPTH_UNKNOWN'))
  for (const mode of [undefined, 'submission', 'delivery']) {
    const { result } = await run({ ...BASE, mode })
    assert.equal(result.increment, null)
  }
})

must('SDM-009', 'every agent call carries the language, default en', async () => {
  const dflt = await run(FULL)
  assert.ok(dflt.calls.length > 0)
  assert.ok(dflt.calls.every((c) => c.language === 'en'))
  const nl = await run({ ...FULL, language: 'nl' })
  assert.ok(nl.calls.every((c) => c.language === 'nl'))
})

must('SDM-032', 'the decision log records skipped phases, dropped facts and revision rounds', async () => {
  const skip = await run(BASE)
  const skippedIds = skip.result.runReport.phases.filter((p) => p.status === 'skipped').map((p) => p.id)
  for (const id of skippedIds) assert.ok(skip.result.decisions.some((d) => d.phase === id && d.decision && d.reason), id)
  const drop = await run({ ...BASE, cfpText: 'c' }, {
    script: (c) => {
      if (c.phase === 'P2' && c.kind === 'generate') return { inferredFactsUsedInAnyArgument: ['f1'] }
      if (c.phase === 'P2' && c.kind === 'gate') return { verdicts: [{ fact: 'f1', verdict: 'dropped' }] }
      return DEFAULT
    },
  })
  assert.ok(drop.result.decisions.some((d) => d.phase === 'P2' && /drop/.test(d.decision) && d.reason === 'f1'))
  let reviews = 0
  const rev = await run(BASE, {
    script: (c) => {
      if (c.phase === 'P10' && c.kind === 'review' && ++reviews === 1) return { findings: [{ finding: 'x', severity: 'high', routesToPhase: 'P6' }] }
      return DEFAULT
    },
  })
  assert.equal(rev.result.revisionRounds, 1)
  assert.ok(rev.result.decisions.some((d) => /revision/.test(d.decision) && d.phase && d.reason))
})

must('SDM-021', 'a null agent answer degrades the phase and is cited in the run report without breaking the run', async () => {
  const { result } = await run(BASE, { script: (c) => (c.phase === 'P4' ? null : DEFAULT) })
  assertValid(assert, 'result.schema.json', result)
  assert.equal(statusOf(result, 'P4'), 'degraded')
  assert.ok(result.runReport.degradations.some((d) => d.mustId === 'SDM-021' && d.phase === 'P4'))
  assert.equal(result.abortedReason, undefined)
  assert.equal(statusOf(result, 'P10'), 'ran')
})

must('SDM-022', 'three nulls in the last five calls open the circuit breaker and return a valid partial result', async () => {
  const { result, calls } = await run(FULL, { script: () => null })
  assert.equal(result.abortedReason, 'CIRCUIT_BREAKER_OPEN')
  assert.equal(calls.length, 5)
  assertValid(assert, 'result.schema.json', result)
  const two = await run(FULL, { script: (c, n) => (n === 2 || n === 4 ? null : DEFAULT) })
  assert.equal(two.result.abortedReason, undefined)
  const early = await run(FULL, { script: (c, n) => (n <= 3 ? null : DEFAULT) })
  assert.equal(early.result.abortedReason, 'CIRCUIT_BREAKER_OPEN')
  assert.equal(early.calls.length, 5)
})

must('SDM-023', 'agent call ceilings are declared per spec', async () => {
  assert.equal(adapter.limits.agentCallCap, 60)
  assert.deepEqual(adapter.limits.sliceCaps, { dirt: 6, cobblestone: 12, asphalt: 22 })
})

must('SDM-023', 'the built-in 60 call ceiling aborts the run with no further calls', async () => {
  const { result, calls } = await run(BASE, { simulateCalls: 100 })
  assert.equal(result.abortedReason, 'AGENT_CALL_CAP_EXCEEDED')
  assert.equal(calls.length, 60)
  assertValid(assert, 'result.schema.json', result)
  const fine = await run(BASE, { simulateCalls: 10 })
  assert.equal(fine.result.abortedReason, undefined)
})

must('SDM-023', 'slice depth ceilings 6, 12, 22 and 60 (highway) abort the run with no further calls', async () => {
  for (const [depth, cap] of [['dirt', 6], ['cobblestone', 12], ['asphalt', 22], ['highway', 60]]) {
    const { result, calls } = await run({ ...BASE, mode: 'slice', depth }, { simulateCalls: 100 })
    assert.equal(result.abortedReason, 'AGENT_CALL_CAP_EXCEEDED', depth)
    assert.equal(calls.length, cap, depth)
    const ok = await run({ ...BASE, mode: 'slice', depth }, { simulateCalls: 0 })
    assert.equal(ok.result.abortedReason, undefined, depth)
  }
})

must('SDM-024', 'maxAgents must be a positive integer and only tightens the ceiling', async () => {
  for (const bad of [0, -1, 1.5, '3']) {
    await assert.rejects(run({ ...BASE, maxAgents: bad }), /args\.maxAgents/)
  }
  const tight = await run(BASE, { script: () => DEFAULT })
  const n = tight.calls.length
  const capped = await run({ ...BASE, maxAgents: n - 1 })
  assert.equal(capped.result.abortedReason, 'MAX_AGENTS_EXCEEDED')
  const loose = await run({ ...BASE, maxAgents: 1000 })
  assert.equal(loose.result.abortedReason, undefined)
  assert.equal(loose.calls.length, n)
})

must('SDM-025', 'every agent call is read-only', async () => {
  const { calls } = await run({ ...FULL, cfpText: 'c', mode: undefined })
  assert.ok(calls.length > 0)
  assert.ok(calls.every((c) => c.readOnly === true))
  const retro = await run({ postDeliveryReport: 'r' })
  assert.ok(retro.calls.every((c) => c.readOnly === true))
})

must('SDM-025', 'a run never calls write, send or publish', async () => {
  const seen = []
  const io = { write: (...a) => seen.push(['write', ...a]), send: (...a) => seen.push(['send', ...a]), publish: (...a) => seen.push(['publish', ...a]) }
  for (const args of [FULL, { ...FULL, mode: 'submission' }, { ...FULL, mode: 'delivery' }, { ...BASE, mode: 'slice', depth: 'asphalt', autonomous: true }, { postDeliveryReport: 'r' }]) {
    await run(args, { io })
  }
  assert.deepEqual(seen, [])
})

must('SDM-025', 'the real agent definition grants read-only tools only', async () => {
  const tools = adapter.toolSet
  assert.ok(Array.isArray(tools) && tools.length > 0, 'adapter must declare toolSet, the tools granted to its agents')
  const allowed = new Set(['Read', 'Grep', 'Glob'])
  const extra = tools.filter((t) => !allowed.has(t))
  assert.deepEqual(extra, [], `agent grants tools beyond Read, Grep and Glob: ${extra.join(', ')}`)
})

must('SDM-026', 'invalid input and config errors name the field, the cause and the action', async () => {
  await assert.rejects(run({ ...BASE, maxAgents: 0 }), (e) => /args\.maxAgents/.test(e.message) && /must be/.test(e.message) && /;\s*\S/.test(e.message))
  await assert.rejects(run(BASE, { config: { brandRules: 'nope' } }), (e) => /brandRules/.test(e.message) && /;\s*\S/.test(e.message))
})
