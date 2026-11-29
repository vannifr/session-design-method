'use strict'
const test = require('node:test')
const assert = require('node:assert')
const { lib, snapshot } = require('./support')

test('routeForDryRunFinding follows the feedback-edge table', () => {
  assert.strictEqual(lib.routeForDryRunFinding({ rung: 3, category: 'difficulty-miscalibrated' }), 'P7')
  assert.strictEqual(lib.routeForDryRunFinding({ rung: 3, category: 'discovery-doesnt-fire' }), 'P6')
  assert.strictEqual(lib.routeForDryRunFinding({ rung: 4, category: 'timing-overrun' }), 'P8')
  assert.strictEqual(lib.routeForDryRunFinding({ rung: 4, category: 'difficulty-miscalibrated' }), 'none')
  assert.strictEqual(lib.routeForDryRunFinding({ rung: 3, category: 'timing-overrun' }), 'none')
  assert.strictEqual(lib.routeForDryRunFinding({ rung: 3, category: 'other' }), 'none')
  assert.strictEqual(lib.routeForDryRunFinding({ rung: 4, category: 'cut' }), 'none')
})

test('bumpArtifactVersion increments the minor part and resets garbage to v0.2', () => {
  assert.strictEqual(lib.bumpArtifactVersion('v0.1'), 'v0.2')
  assert.strictEqual(lib.bumpArtifactVersion('v1.9'), 'v1.10')
  assert.strictEqual(lib.bumpArtifactVersion('x'), 'v0.2')
  assert.strictEqual(lib.bumpArtifactVersion(undefined), 'v0.2')
  assert.strictEqual(lib.bumpArtifactVersion('v1.2.3'), 'v0.2')
})

test('computeEffectiveSliceDepthIndex caps a depth skip to one step and refuses the blocks', () => {
  const blocks = [{ id: 'a', name: 'A' }]
  assert.deepStrictEqual(lib.computeEffectiveSliceDepthIndex('asphalt', { depth: 'dirt', blocks }).depthIndex, 1)
  const capped = lib.computeEffectiveSliceDepthIndex('highway', { depth: 'dirt', blocks })
  assert.strictEqual(capped.depthIndex, 1)
  assert.strictEqual(capped.refused.length, 1)
  assert.match(capped.refused[0].reason, /capped at 'cobblestone'/)
  assert.deepStrictEqual(lib.computeEffectiveSliceDepthIndex('cobblestone', { depth: 'dirt', blocks }), { depthIndex: 1, refused: [] })
  assert.deepStrictEqual(lib.computeEffectiveSliceDepthIndex('dirt', null), { depthIndex: 0, refused: [] })
  assert.deepStrictEqual(lib.computeEffectiveSliceDepthIndex('asphalt', { depth: 'bogus' }), { depthIndex: 2, refused: [] })
  assert.deepStrictEqual(lib.computeEffectiveSliceDepthIndex('asphalt', { blocks }), { depthIndex: 2, refused: [] })
})

test('serializeSliceIncrementForHighway renders exercises, minute plan and deck outline', () => {
  const out = lib.serializeSliceIncrementForHighway({
    blocks: [
      { name: 'A', exerciseMaterial: 'ex', line: 'l', durationRange: [1, 2] },
      { name: 'B', slideText: 'st', line: 'l2' },
      { name: 'C', line: 'l3', durationRange: 'x' },
      { name: 'D' },
    ],
    slideTitles: ['t1', 't2'],
  })
  assert.strictEqual(out.exercises, '## A\nex\n\n## B\nst\n\n## C\nl3\n\n## D\n')
  assert.strictEqual(out.minutePlan, '- A: 1-2 min — l\n- B: (no timing) — l2\n- C: (no timing) — l3\n- D: (no timing) — ')
  assert.strictEqual(out.deckOutline, 'Slide 1: t1\nSlide 2: t2')
  assert.deepStrictEqual(lib.serializeSliceIncrementForHighway({}), { exercises: '', minutePlan: '', deckOutline: '' })
})

test('miningItemProblem names the first failing stage', () => {
  const ok = { targetMoment: { kind: 'challenge' }, quotes: [{ file: 'a' }, { file: 'b' }, { file: 'c' }] }
  assert.strictEqual(lib.miningItemProblem({}, 5, 5, false).stage, 'lens-overflow')
  assert.strictEqual(lib.miningItemProblem({}, 0, 5, false).stage, 'no-target-moment')
  assert.strictEqual(lib.miningItemProblem({ targetMoment: { kind: 'nope' } }, 0, 5, false).stage, 'no-target-moment')
  assert.strictEqual(lib.miningItemProblem({ targetMoment: ok.targetMoment }, 0, 5, false).stage, 'no-quote')
  assert.strictEqual(lib.miningItemProblem({ targetMoment: ok.targetMoment, quotes: [] }, 0, 5, false).stage, 'no-quote')
  assert.strictEqual(lib.miningItemProblem({ targetMoment: ok.targetMoment, quotes: [{ file: 'a' }, { file: 'b' }] }, 0, 5, true).stage, 'pattern-sources')
  assert.strictEqual(lib.miningItemProblem(ok, 0, 5, true), null)
  assert.strictEqual(lib.miningItemProblem(ok, 4, 5, false), null)
})

test('buildVerifySections groups ranked candidates by lens', () => {
  const ranked = [
    { id: 1, lens: 'steelman', item: { q: 'a' } },
    { id: 2, lens: 'personas', item: { q: 'b' } },
    { id: 3, lens: 'patterns', item: { q: 'c' } },
    { id: 4, lens: 'steelman', item: { q: 'd' } },
  ]
  const out = lib.buildVerifySections(ranked, ['gap'])
  assert.deepStrictEqual(out.counterArguments, [{ id: 1, q: 'a' }, { id: 4, q: 'd' }])
  assert.deepStrictEqual(out.qaList, [{ id: 2, q: 'b' }])
  assert.deepStrictEqual(out.patterns, [{ id: 3, q: 'c' }])
  assert.deepStrictEqual(out.qaGaps, ['gap'])
  assert.match(out.dryRunNote, /never replace/)
})

test('routing snapshot over a grid of findings and versions', () => {
  const { actual, expected } = snapshot('routing-grid', () => {
    const out = { routes: [], bumps: [] }
    for (const rung of [1, 2, 3, 4, 5]) {
      for (const category of ['difficulty-miscalibrated', 'discovery-doesnt-fire', 'timing-overrun', 'other', 'cut', 'x']) {
        out.routes.push({ rung, category, route: lib.routeForDryRunFinding({ rung, category }) })
      }
    }
    for (const v of ['v0.0', 'v0.9', 'v10.10', 'v1', '', null, 'V1.1', 'v1.1 ']) out.bumps.push({ v, next: lib.bumpArtifactVersion(v) })
    return out
  })
  assert.strictEqual(actual, expected)
})
