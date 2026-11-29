'use strict'
const test = require('node:test')
const assert = require('node:assert')
const { lib, block, baseIncrement, baseContext, snapshot } = require('./support')

const gate = (inc, ctx) => lib.computeAutonomousGate(inc, ctx)

test('a complete dirt increment passes the autonomous gate', () => {
  const out = gate(baseIncrement(), baseContext())
  assert.strictEqual(out.required, false)
  assert.deepStrictEqual(out.reasons, [])
})

test('depths above cobblestone always require a human', () => {
  for (const depth of ['asphalt', 'highway']) {
    const out = gate(baseIncrement({ depth }), baseContext())
    assert.strictEqual(out.required, true)
    assert.ok(out.reasons.length > 0)
  }
})

test('each broken precondition adds a reason', () => {
  const cases = {
    wholeRoute: baseIncrement({ dod: { wholeRoute: false, timingWithinSlot: true } }),
    timing: baseIncrement({ dod: { wholeRoute: true, timingWithinSlot: false } }),
    fewBlocks: baseIncrement({ blocks: [block(1), block(2), block(3)] }),
    manyBlocks: baseIncrement({ blocks: [1, 2, 3, 4, 5, 6].map((i) => block(i)) }),
    cut: baseIncrement({ cutProposals: [{ id: 'c' }] }),
    refused: baseIncrement({ refused: [{ id: 'r', reason: 'x' }] }),
    reminder: baseIncrement({ humanGate: { reminder: 'check' } }),
    badBlock: baseIncrement({ blocks: [block(1), block(2), block(3), { id: 'x' }] }),
    guardFail: baseIncrement({ guard: { checks: [{ id: 'g', status: 'fail' }] } }),
  }
  for (const [name, inc] of Object.entries(cases)) {
    const out = gate(inc, baseContext())
    assert.strictEqual(out.required, true, name)
    assert.ok(out.reasons.length > 0, name)
  }
})

test('context decides: pending items, engagement and missing increment', () => {
  assert.strictEqual(gate(baseIncrement(), baseContext({ pendingYou: ['q'] })).required, true)
  assert.strictEqual(gate(baseIncrement(), baseContext({ engagement: 'bogus' })).required, true)
  assert.strictEqual(gate(baseIncrement(), baseContext({ engagement: 'none' })).required, false)
  assert.strictEqual(gate(baseIncrement(), baseContext({ engagement: 'booking' })).required, false)
  assert.strictEqual(gate(null, baseContext()).required, true)
})

test('open assumptions and markers force a human', () => {
  const open = gate(baseIncrement({ assumptions: [{ id: 'a', text: 'x', status: 'open' }] }), baseContext())
  assert.strictEqual(open.required, true)
  const marker = gate(baseIncrement({ blocks: [block(1, { line: 'see [EVIDENCE NEEDED: x]' }), block(2), block(3), block(4)] }), baseContext())
  assert.strictEqual(marker.required, true)
  assert.ok(marker.reasons.some((r) => /EVIDENCE NEEDED/.test(r)))
  assert.deepStrictEqual(marker.carriedMarkers, [])
})

test('isValidAssumption requires id, text and status', () => {
  assert.strictEqual(lib.isValidAssumption({ id: 'a', text: 't', status: 'open' }), lib.isValidAssumption({ id: 'a', text: 't', status: 'open' }))
  assert.strictEqual(lib.isValidAssumption(null), false)
  assert.strictEqual(lib.isValidAssumption({}), false)
  assert.strictEqual(lib.isValidAssumption('x'), false)
})

test('arc guard constants and checks per depth', () => {
  for (const d of ['dirt', 'cobblestone', 'asphalt', 'highway']) {
    const checks = lib.arcChecksForDepth(d)
    assert.ok(Array.isArray(checks))
  }
  assert.strictEqual(lib.arcNormalize('  A \n b  '), 'a b')
})

test('gate snapshot over generated increments', () => {
  const { actual, expected } = snapshot('gates-grid', () => {
    const out = []
    const depths = ['dirt', 'cobblestone', 'asphalt', 'highway', 'bogus']
    const engagements = ['booking', 'cfp', 'none', 'x']
    const counts = [0, 3, 4, 5, 6]
    for (const depth of depths) for (const engagement of engagements) for (const n of counts) for (const pending of [0, 1]) {
      const inc = baseIncrement({ depth, blocks: Array.from({ length: n }, (_, i) => block(i + 1)) })
      const ctx = baseContext({ engagement, pendingYou: pending ? ['q'] : [] })
      out.push({ depth, engagement, n, pending, result: gate(inc, ctx) })
    }
    return out
  })
  assert.strictEqual(actual, expected)
})
