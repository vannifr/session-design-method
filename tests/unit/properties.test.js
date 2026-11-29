'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fc = require('fast-check')
const { lib, block, baseIncrement, baseContext } = require('./support')

const finding = fc.record({
  rung: fc.integer({ min: 0, max: 6 }),
  category: fc.oneof(fc.constantFrom('difficulty-miscalibrated', 'discovery-doesnt-fire', 'timing-overrun', 'other'), fc.string()),
})

test('routeForDryRunFinding returns none or a known phase', () => {
  fc.assert(fc.property(finding, (f) => {
    const r = lib.routeForDryRunFinding(f)
    return r === 'none' || lib.PHASE_ORDER.includes(r)
  }))
})

test('bumpArtifactVersion always yields vN.M and is strictly increasing in M', () => {
  fc.assert(fc.property(fc.nat(50), fc.nat(500), (a, b) => {
    const next = lib.bumpArtifactVersion(`v${a}.${b}`)
    return next === `v${a}.${b + 1}`
  }))
  fc.assert(fc.property(fc.string(), (s) => /^v\d+\.\d+$/.test(lib.bumpArtifactVersion(s))))
})

test('computeEffectiveSliceDepthIndex never exceeds the previous depth by more than one', () => {
  const depth = fc.constantFrom('dirt', 'cobblestone', 'asphalt', 'highway')
  fc.assert(fc.property(depth, depth, (target, prior) => {
    const out = lib.computeEffectiveSliceDepthIndex(target, { depth: prior, blocks: [{ id: 'a', name: 'A' }] })
    const order = ['dirt', 'cobblestone', 'asphalt', 'highway']
    return out.depthIndex <= order.indexOf(prior) + 1 && out.depthIndex <= order.indexOf(target)
  }))
})

test('the autonomous gate never waives a human above cobblestone', () => {
  fc.assert(fc.property(fc.constantFrom('asphalt', 'highway'), fc.constantFrom('booking', 'cfp', 'none'), (depth, engagement) => {
    return lib.computeAutonomousGate(baseIncrement({ depth }), baseContext({ engagement })).required === true
  }))
})

test('the autonomous gate requires a human whenever the block count leaves 4..5', () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 12 }), (n) => {
    const inc = baseIncrement({ blocks: Array.from({ length: n }, (_, i) => block(i + 1)) })
    const out = lib.computeAutonomousGate(inc, baseContext())
    return n >= 4 && n <= 5 ? out.required === false : out.required === true
  }))
})

test('the revision loop is bounded', () => {
  assert.ok(lib.MAX_REVISION_ROUNDS >= 0 && lib.MAX_REVISION_ROUNDS <= 3)
  assert.ok(lib.AGENT_CALL_CAP > 0 && lib.AGENT_CALL_CAP <= 100)
})
