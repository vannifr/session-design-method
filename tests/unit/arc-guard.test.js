'use strict'
const test = require('node:test')
const assert = require('node:assert')
const { lib, snapshot } = require('./support')

const B = (o) => ({ id: 'x', name: 'N', ...o })
const ctxOf = (o) => ({ blocks: [], slideTitles: [], audienceRoles: [], coreSentences: [], cutProposals: [], contentMinutes: 30, ...o })
const run = (id, ctx) => lib.ARC_MECHANICAL_CHECKS[id](ctx)

test('segments: open without blocks, pass for 4..5, fail otherwise', () => {
  const mk = (n) => ctxOf({ blocks: Array.from({ length: n }, (_, i) => B({ id: `b${i}` })) })
  assert.strictEqual(run('segments-with-reset', mk(0)).status, 'open')
  assert.strictEqual(run('segments-with-reset', mk(3)).status, 'fail')
  assert.strictEqual(run('segments-with-reset', mk(4)).status, 'pass')
  assert.strictEqual(run('segments-with-reset', mk(5)).status, 'pass')
  assert.strictEqual(run('segments-with-reset', mk(6)).status, 'fail')
  assert.strictEqual(run('segments-with-reset', mk(4)).evidence, '4 segments')
})

test('net minutes: open, pass at the boundary, fail above it with a fix', () => {
  const blocks = (a, b) => [B({ durationRange: [1, a] }), B({ durationRange: [1, b] })]
  assert.strictEqual(run('net-minutes', ctxOf({ blocks: [B()] })).status, 'open')
  assert.strictEqual(run('net-minutes', ctxOf({ blocks: blocks(10, 20) })).status, 'pass')
  const over = run('net-minutes', ctxOf({ blocks: blocks(10, 21) }))
  assert.strictEqual(over.status, 'fail')
  assert.match(over.fix, /cut 1 min/)
  assert.strictEqual(run('net-minutes', ctxOf({ blocks: blocks(10, 21), cutProposals: ['drop B'] })).fix, 'drop B')
})

test('roles: open, pass, fail naming missing roles', () => {
  const blocks = [B({ line: 'for the Manager here' })]
  assert.strictEqual(run('role-coverage', ctxOf({ blocks })).status, 'open')
  assert.strictEqual(run('role-coverage', ctxOf({ blocks, audienceRoles: ['manager'] })).status, 'pass')
  const f = run('role-coverage', ctxOf({ blocks, audienceRoles: ['manager', 'Dev', 'Ops'] }))
  assert.strictEqual(f.status, 'fail')
  assert.match(f.evidence, /Dev, Ops/)
})

test('interaction: pass, open without delivery data, fail otherwise', () => {
  assert.strictEqual(run('interaction-moment', ctxOf({ blocks: [B({ interactionKind: 'predict' })] })).status, 'pass')
  assert.strictEqual(run('interaction-moment', ctxOf({ blocks: [B()] })).status, 'open')
  assert.strictEqual(run('interaction-moment', ctxOf({ blocks: [B({ delivery: 'story' })] })).status, 'fail')
  assert.strictEqual(run('interaction-moment', ctxOf({ blocks: [B({ interactionKind: 'other' })] })).status, 'fail')
})

test('agenda: finds agenda-like titles in slide titles and block names', () => {
  assert.strictEqual(run('no-agenda-slide', ctxOf()).status, 'open')
  assert.strictEqual(run('no-agenda-slide', ctxOf({ slideTitles: ['Why now'] })).status, 'pass')
  const f = run('no-agenda-slide', ctxOf({ slideTitles: ['Our Agenda'] }))
  assert.strictEqual(f.status, 'fail')
  assert.match(f.evidence, /Our Agenda/)
  assert.strictEqual(run('no-agenda-slide', ctxOf({ blocks: [B({ name: 'Program overview' })] })).status, 'fail')
  assert.strictEqual(run('no-agenda-slide', ctxOf({ blocks: [B({ name: 'Programmatic' })] })).status, 'pass')
  assert.strictEqual(run('no-agenda-slide', ctxOf({ slideTitles: [5, 'ok'] })).status, 'pass')
})

test('arc alternation: beats, feelings and runs', () => {
  const beat = (b, f = 'calm') => B({ beat: b, feeling: f })
  assert.strictEqual(run('arc-alternation', ctxOf()).status, 'open')
  assert.strictEqual(run('arc-alternation', ctxOf({ blocks: [beat('is'), B()] })).status, 'open')
  assert.strictEqual(run('arc-alternation', ctxOf({ blocks: [beat('is', 'one two three four five')] })).status, 'open')
  assert.strictEqual(run('arc-alternation', ctxOf({ blocks: [beat('is', ' ')] })).status, 'open')
  assert.strictEqual(run('arc-alternation', ctxOf({ blocks: [beat('is', 'one two three four')] })).status, 'fail')
  assert.strictEqual(run('arc-alternation', ctxOf({ blocks: [beat('is'), beat('is')] })).status, 'fail')
  assert.strictEqual(run('arc-alternation', ctxOf({ blocks: [beat('is'), beat('is'), beat('is'), beat('can')] })).status, 'fail')
  assert.strictEqual(run('arc-alternation', ctxOf({ blocks: [beat('is'), beat('is'), beat('can')] })).status, 'pass')
})

test('signpost: the core sentence must return in every block after the first', () => {
  const blocks = [B({ id: 'a' }), B({ id: 'b', keyLines: ['Remember: LESS is more'] }), B({ id: 'c', line: 'nope' })]
  assert.strictEqual(run('signpost-per-boundary', ctxOf({ blocks })).status, 'open')
  const f = run('signpost-per-boundary', ctxOf({ blocks, coreSentences: ['less is more'] }))
  assert.strictEqual(f.status, 'fail')
  assert.match(f.evidence, /: c$/)
  assert.strictEqual(run('signpost-per-boundary', ctxOf({ blocks: blocks.slice(0, 2), coreSentences: ['less is more'] })).status, 'pass')
})

test('demo fallback and verbatim opening', () => {
  assert.strictEqual(run('demo-in-steps-fallback', ctxOf({ blocks: [B()] })).status, 'pass')
  assert.strictEqual(run('demo-in-steps-fallback', ctxOf({ blocks: [B({ isDemoBlock: true })] })).status, 'fail')
  assert.strictEqual(run('demo-in-steps-fallback', ctxOf({ blocks: [B({ isDemoBlock: true, demoFallback: 'video' })] })).status, 'pass')
  assert.strictEqual(run('demo-in-steps-fallback', ctxOf({ blocks: [B({ isDemoBlock: true, demoCheck: { fallback: true } })] })).status, 'pass')
  assert.strictEqual(run('verbatim-first-sentences', ctxOf({ blocks: [B()] })).status, 'open')
  assert.strictEqual(run('verbatim-first-sentences', ctxOf({ blocks: [B({ verbatimOpening: 'Hello' })] })).status, 'pass')
  assert.strictEqual(run('verbatim-first-sentences', ctxOf({ blocks: [B({ verbatimOpening: ' ' })] })).status, 'fail')
  assert.strictEqual(run('verbatim-first-sentences', ctxOf()).status, 'open')
})

test('arcChecksForDepth grows with depth', () => {
  const counts = ['dirt', 'cobblestone', 'asphalt', 'highway'].map((d) => lib.arcChecksForDepth(d).length)
  assert.deepStrictEqual(counts, [9, 14, 19, 20])
  assert.deepStrictEqual(lib.arcChecksForDepth('bogus'), [])
})

test('verifyJudgedResult trusts a pass only with a findable quote', () => {
  const check = { id: 'core-sentence', technique: 1 }
  const src = ['the core line is here']
  assert.strictEqual(lib.verifyJudgedResult(check, null, src).status, 'open')
  assert.strictEqual(lib.verifyJudgedResult(check, { status: 'weird' }, src).status, 'open')
  assert.deepStrictEqual(lib.verifyJudgedResult(check, { status: 'fail', evidence: 'e' }, src), { id: 'core-sentence', technique: 1, status: 'fail', evidence: 'e', fix: 'no fix given: rework this point' })
  assert.strictEqual(lib.verifyJudgedResult(check, { status: 'fail', evidence: 'e', fix: 'f' }, src).fix, 'f')
  assert.deepStrictEqual(lib.verifyJudgedResult(check, { status: 'open', evidence: 'e' }, src), { id: 'core-sentence', technique: 1, status: 'open', evidence: 'e', fix: null })
  const pass = lib.verifyJudgedResult(check, { status: 'pass', evidence: 'ok', line: '  The Core Line ' }, src)
  assert.strictEqual(pass.status, 'pass')
  assert.strictEqual(pass.evidence, 'ok [line: "The Core Line"]')
  assert.strictEqual(lib.verifyJudgedResult(check, { status: 'pass', evidence: 'ok', line: 'absent' }, src).status, 'open')
  assert.strictEqual(lib.verifyJudgedResult(check, { status: 'pass', evidence: 'ok' }, src).status, 'open')
})

test('guardReasons names the cause', () => {
  assert.deepStrictEqual(lib.guardReasons({}, { guardEnabled: true }), ['guard missing or unreadable'])
  assert.deepStrictEqual(lib.guardReasons({ guard: { checks: [] } }, { guardEnabled: false }), ['guard did not run (args.guard is false)'])
  assert.deepStrictEqual(lib.guardReasons({ guard: { checks: [{ id: 'a', status: 'pass' }] } }, {}), [])
  assert.deepStrictEqual(lib.guardReasons({ guard: { checks: [{ id: 'a', status: 'pass' }, { id: 'b', status: 'fail' }, { id: 'c', status: 'open' }] } }, {}), ['guard checks not all pass: b (fail), c (open)'])
})

test('buildArcGuardOutput summarises checks and suggests dry-run findings', () => {
  const checks = [{ id: 'net-minutes', status: 'fail', evidence: 'e', fix: 'f' }, { id: 'x', status: 'fail', evidence: 'e2', fix: 'f2' }, { id: 'y', status: 'pass' }, { id: 'z', status: 'open' }]
  const input = { audienceRoles: ['a'], coreSentences: ['s1', 's2'] }
  const inc = { blocks: [B({ id: 'b1', beat: 'is', feeling: 'f', line: 'a' }), B({ id: 'b2' })] }
  const out = lib.buildArcGuardOutput('cobblestone', inc, input, checks)
  assert.strictEqual(out.summary, '1 pass, 2 fail, 1 open')
  assert.deepStrictEqual(out.suggestedDryRunFindings.map((f) => [f.rung, f.category, f.note]), [[2, 'timing-overrun', 'net-minutes: e. Fix: f'], [2, 'other', 'x: e2. Fix: f2']])
  assert.strictEqual(out.arc.coreSentence, 's1 | s2')
  assert.deepStrictEqual(out.arc.beats, [{ blockId: 'b1', beat: 'is', feeling: 'f' }, { blockId: 'b2', beat: null, feeling: null }])
  assert.deepStrictEqual(out.arc.roleCoverage, [{ role: 'a', covered: true, blocks: ['b1'] }])
  const bare = lib.buildArcGuardOutput('dirt', inc, { audienceRoles: [], coreSentences: [] }, [])
  assert.strictEqual(bare.arc.coreSentence, null)
  assert.strictEqual(bare.arc.roleCoverage, null)
})

test('text helpers', () => {
  assert.deepStrictEqual(lib.normalizeCoreSentences([' a ', '', 3, 'b']), ['a', 'b'])
  assert.deepStrictEqual(lib.normalizeCoreSentences('  x '), ['x'])
  assert.deepStrictEqual(lib.arcBlockTexts({ name: 'n', line: ' ', keyLines: ['k', 5], slideTexts: ['s'] }), ['n', 'k', 's'])
  assert.deepStrictEqual(lib.arcBlockTexts({ keyLines: 'k' }), [])
  assert.strictEqual(lib.arcGuardInputBlock({ audienceRoles: [], coreSentences: [], arcText: '' }).includes('(not supplied)'), true)
  assert.match(lib.arcGuardInputBlock({ audienceRoles: ['a', 'b'], coreSentences: ['x', 'y'], arcText: 'arc' }), /arc\nAudience roles: a; b\nCore sentence\(s\): x \| y/)
  assert.deepStrictEqual(lib.ARC_SEGMENTS, { min: 4, max: 5 })
})

test('arc guard snapshot over a grid of contexts', () => {
  const { actual, expected } = snapshot('arc-guard-grid', () => {
    const out = []
    const beats = [['is', 'can', 'is', 'can'], ['is', 'is', 'is', 'can'], ['can', 'can'], ['is']]
    for (const bs of beats) for (const roles of [[], ['x'], ['x', 'y']]) for (const core of [[], ['core']]) for (const n of [10, 40]) {
      const blocks = bs.map((beat, i) => B({ id: `b${i}`, beat, feeling: i % 2 ? 'a b c d e' : 'warm', line: i % 2 ? 'core x' : 'plain', durationRange: [2, 12], interactionKind: i === 1 ? 'think' : undefined }))
      const ctx = ctxOf({ blocks, audienceRoles: roles, coreSentences: core, contentMinutes: n })
      const res = {}
      for (const [id, fn] of Object.entries(lib.ARC_MECHANICAL_CHECKS)) res[id] = fn(ctx)
      out.push({ bs, roles, core, n, res })
    }
    return out
  })
  assert.strictEqual(actual, expected)
})

test('weight vs minutes: open without ranks or minutes, pass when rank 1 gets its share, fail at 8 percent', () => {
  const blocks = [B({ id: 'a', durationRange: [1, 4] }), B({ id: 'b', durationRange: [1, 46] })]
  const ranks = (blockIds) => [{ concept: 'Craft', rank: 1, blockIds }]
  assert.strictEqual(lib.ARC_OPTIONAL_MECHANICAL_CHECKS['weight-vs-minutes'](ctxOf({ blocks })).status, 'open')
  assert.strictEqual(lib.ARC_OPTIONAL_MECHANICAL_CHECKS['weight-vs-minutes'](ctxOf({ blocks, conceptRanks: ranks([]) })).status, 'open')
  assert.strictEqual(lib.ARC_OPTIONAL_MECHANICAL_CHECKS['weight-vs-minutes'](ctxOf({ blocks: [B({ id: 'a' })], conceptRanks: ranks(['a']) })).status, 'open')
  const low = lib.ARC_OPTIONAL_MECHANICAL_CHECKS['weight-vs-minutes'](ctxOf({ blocks, conceptRanks: ranks(['a']) }))
  assert.strictEqual(low.status, 'fail')
  assert.match(low.evidence, /Craft/)
  assert.match(low.evidence, /8%/)
  assert.match(low.fix, /Craft/)
  assert.strictEqual(lib.ARC_OPTIONAL_MECHANICAL_CHECKS['weight-vs-minutes'](ctxOf({ blocks, conceptRanks: ranks(['b']) })).status, 'pass')
})

test('weight vs minutes: only rank 1 concepts are judged', () => {
  const blocks = [B({ id: 'a', durationRange: [1, 4] }), B({ id: 'b', durationRange: [1, 46] })]
  const res = lib.ARC_OPTIONAL_MECHANICAL_CHECKS['weight-vs-minutes'](ctxOf({ blocks, conceptRanks: [{ concept: 'Minor', rank: 3, blockIds: ['a'] }, { concept: 'Major', rank: 1, blockIds: ['b'] }] }))
  assert.strictEqual(res.status, 'pass')
})

test('guard checks: weight-vs-minutes only when ranks are supplied, lens lessons only when supplied', () => {
  assert.ok(!lib.arcChecksForDepth('dirt').some((c) => c.id === 'weight-vs-minutes'))
  const withRanks = lib.arcChecksForDepth('dirt', { conceptRanks: [{ concept: 'C', rank: 1, blockIds: ['a'] }], lessons: [] })
  assert.ok(withRanks.some((c) => c.id === 'weight-vs-minutes' && c.kind === 'mechanical'))
  const withLessons = lib.arcChecksForDepth('dirt', { conceptRanks: [], lessons: [{ id: 'L01', rule: 'Open with the claim.', check: 'lens' }, { id: 'L02', rule: 'No hedging.', check: 'grep', pattern: 'maybe' }] })
  const lesson = withLessons.filter((c) => c.id.startsWith('lesson-'))
  assert.deepStrictEqual(lesson.map((c) => c.id), ['lesson-L01'])
  assert.strictEqual(lesson[0].kind, 'judged')
  assert.strictEqual(lesson[0].question, 'Open with the claim.')
})
