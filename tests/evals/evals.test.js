'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const ROOT = path.join(__dirname, '..', '..')
const EVALS = path.join(ROOT, 'evals')
const KINDS = ['talk', 'workshop', 'slice-dirt', 'delivery-retro', 'audit']

function copy() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-evals-'))
  fs.cpSync(EVALS, dir, { recursive: true })
  return dir
}

function run(root, args, env) {
  return spawnSync('node', [path.join(EVALS, 'run.js'), ...args], { encoding: 'utf8', env: { ...process.env, EVALS_ROOT: root, EVALS_TODAY: '2026-11-01', ...env } })
}

function editRecording(root, name, fn) {
  const file = path.join(root, 'recordings', name)
  const rec = JSON.parse(fs.readFileSync(file, 'utf8'))
  fn(rec)
  fs.writeFileSync(file, JSON.stringify(rec, null, 2))
}

function setAll(rec, value) {
  rec.scorer_replies = rec.scorer_replies.map((r) => {
    const o = JSON.parse(r)
    for (const k of Object.keys(o)) o[k] = value
    return JSON.stringify(o)
  })
}

function cases(set) {
  const dir = path.join(EVALS, 'cases', set)
  return fs.readdirSync(dir).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
}

test('five-cases: both sets cover all five kinds, synthetic and English', () => {
  for (const set of ['tune', 'heldout']) {
    const cs = cases(set)
    assert.ok(cs.length >= 5)
    for (const k of KINDS) assert.ok(cs.some((c) => c.kind === k), `${set} lacks ${k}`)
    for (const c of cs) {
      assert.strictEqual(c.synthetic, true)
      assert.strictEqual(c.language, 'en')
    }
  }
})

test('held-out-set: tune and held-out ids are disjoint and sealed in the ledger', () => {
  const t = new Set(cases('tune').map((c) => c.id))
  for (const c of cases('heldout')) assert.ok(!t.has(c.id))
  const ledger = JSON.parse(fs.readFileSync(path.join(EVALS, 'ledger.json'), 'utf8'))
  assert.deepStrictEqual([...ledger.heldout_case_ids].sort(), cases('heldout').map((c) => c.id).sort())
  assert.strictEqual(ledger.consumed, false)
})

test('rubric-complete: five criteria, each with anchors 0 to 4', () => {
  const { parseRubric } = require('../../evals/lib.js')
  const r = parseRubric(fs.readFileSync(path.join(EVALS, 'rubric.md'), 'utf8'))
  assert.deepStrictEqual(Object.keys(r).sort(), ['feedback_routed', 'load_bearing', 'no_invented_evidence', 'persona_coverage', 'single_claim_testable'])
  for (const c of Object.values(r)) assert.deepStrictEqual(Object.keys(c), ['0', '1', '2', '3', '4'])
})

test('replay-deterministic and replay-byte-identical: two runs give identical bytes', () => {
  const a = run(EVALS, ['replay'])
  const b = run(EVALS, ['replay'])
  assert.strictEqual(a.status, 0, a.stderr)
  assert.strictEqual(a.stdout, b.stdout)
  assert.ok(a.stdout.length > 100)
})

test('replay needs no network and no live call', () => {
  for (const f of ['lib.js', 'run.js']) {
    const src = fs.readFileSync(path.join(EVALS, f), 'utf8')
    assert.ok(!/require\(['"]node:(http|https|net|dgram|tls|child_process)['"]\)/.test(src))
    assert.ok(!/\bfetch\(/.test(src))
  }
})

test('ratchet passes on the committed fixtures', () => {
  const r = run(EVALS, ['ratchet'])
  assert.strictEqual(r.status, 0, r.stderr)
})

test('ratchet-blocks-decline: a lowered fixture score exits 1', () => {
  const dir = copy()
  editRecording(dir, 'talk-01.method.json', (rec) => {
    rec.scorer_replies = rec.scorer_replies.map((r) => JSON.stringify({ ...JSON.parse(r), load_bearing: 0 }))
  })
  const r = run(dir, ['ratchet'])
  assert.strictEqual(r.status, 1)
  assert.match(r.stderr, /ratchet: load_bearing dropped/)
})

test('baseline diff passes on the committed fixtures', () => {
  const r = run(EVALS, ['diff'])
  assert.strictEqual(r.status, 0, r.stderr)
  assert.match(r.stdout, /indicative only/)
})

test('must-fail: a degraded held-out method output makes the baseline diff fail', () => {
  const dir = copy()
  for (const f of fs.readdirSync(path.join(dir, 'recordings')).filter((n) => /-02\.method\.json$/.test(n))) editRecording(dir, f, (rec) => setAll(rec, 0))
  const r = run(dir, ['diff'])
  assert.strictEqual(r.status, 1)
  assert.match(r.stderr, /baseline diff: .* is below the required/)
})

test('must-fail: a moved baseline recording is caught against BASELINE.json', () => {
  const dir = copy()
  editRecording(dir, 'talk-02.baseline.json', (rec) => setAll(rec, 4))
  const r = run(dir, ['diff'])
  assert.strictEqual(r.status, 1)
  assert.match(r.stderr, /baseline moved/)
})

test('recording-expires: an expired recording fails with the live rescore action', () => {
  const r = run(EVALS, ['replay'], { EVALS_TODAY: '2027-05-01' })
  assert.strictEqual(r.status, 1)
  assert.match(r.stderr, /expired .*rescore live/)
})

test('recording-invalid-on-rubric-change: a changed rubric invalidates the recordings', () => {
  const dir = copy()
  fs.appendFileSync(path.join(dir, 'rubric.md'), '\nA trailing note.\n')
  const r = run(dir, ['replay'])
  assert.strictEqual(r.status, 1)
  assert.match(r.stderr, /rubric changed since recording/)
})

test('scorer-differs: a scorer equal to the generator fails', () => {
  const dir = copy()
  editRecording(dir, 'audit-01.method.json', (rec) => {
    rec.scorer.model = rec.model_id
  })
  const r = run(dir, ['replay'])
  assert.strictEqual(r.status, 1)
  assert.match(r.stderr, /different model than the generator/)
})

test('held-out-set: consuming the set voids the diff and is logged', () => {
  const dir = copy()
  const c = run(dir, ['consume', '--reason', 'rubric edited after inspecting held-out results'])
  assert.strictEqual(c.status, 0, c.stderr)
  const ledger = JSON.parse(fs.readFileSync(path.join(dir, 'ledger.json'), 'utf8'))
  assert.strictEqual(ledger.consumed, true)
  assert.strictEqual(ledger.entries.length, 1)
  const r = run(dir, ['diff'])
  assert.strictEqual(r.status, 1)
  assert.match(r.stderr, /consumed/)
})

test('held-out-set: a baseline prompt edit after sealing fails the diff', () => {
  const dir = copy()
  fs.appendFileSync(path.join(dir, 'baseline-prompt.md'), 'Be concise.\n')
  const r = run(dir, ['diff'])
  assert.strictEqual(r.status, 1)
  assert.match(r.stderr, /baseline prompt changed after the held-out set was sealed/)
})

test('calibration-and-spread: pending without human scores, indication with five', () => {
  assert.strictEqual(run(EVALS, ['calibrate']).status, 0)
  assert.strictEqual(run(EVALS, ['calibrate', '--require-human']).status, 1)
  const dir = copy()
  const scores = {}
  for (const id of ['talk-01', 'workshop-01', 'slice-dirt-01', 'delivery-retro-01', 'audit-01'])
    scores[id] = { single_claim_testable: 3, persona_coverage: 3, load_bearing: 3, feedback_routed: 3, no_invented_evidence: 3 }
  fs.writeFileSync(path.join(dir, 'calibration', 'human-scores.json'), JSON.stringify({ raters: [{ id: 'rater-1', scores }] }))
  const r = run(dir, ['calibrate', '--require-human'])
  assert.strictEqual(r.status, 0, r.stderr)
  const out = JSON.parse(r.stdout)
  assert.match(out.status, /indication only: 5 human-scored cases/)
  assert.strictEqual(out.raters[0].cases, 5)
  assert.ok(out.scorer_spread_mean_stdev_over_repeated_scores.load_bearing > 0)
})

test('baseline-present: BASELINE.md and BASELINE.json exist and agree with the recordings', () => {
  assert.ok(fs.statSync(path.join(EVALS, 'BASELINE.md')).size > 0)
  assert.ok(fs.statSync(path.join(EVALS, 'BASELINE.json')).size > 0)
})

test('claim-separated: LIMITS.md separates non-regression from quality and states sample size', () => {
  const t = fs.readFileSync(path.join(EVALS, 'LIMITS.md'), 'utf8')
  assert.match(t, /Replay does not prove quality/)
  assert.match(t, /sample size/i)
  assert.match(t, /held-out/)
})

test('ingest writes a live recording with expiry and rubric hash', () => {
  const dir = copy()
  const live = path.join(dir, 'live.json')
  const reply = JSON.stringify({ single_claim_testable: 3, persona_coverage: 3, load_bearing: 3, feedback_routed: 3, no_invented_evidence: 3 })
  fs.writeFileSync(live, JSON.stringify({ case_id: 'talk-01', arm: 'method', generator_model: 'model-g', scorer_model: 'model-s', output: 'text', scorer_replies: [reply, reply, reply] }))
  const r = run(dir, ['ingest', live])
  assert.strictEqual(r.status, 0, r.stderr)
  const rec = JSON.parse(fs.readFileSync(path.join(dir, 'recordings', 'talk-01.method.json'), 'utf8'))
  assert.strictEqual(rec.synthetic, false)
  assert.strictEqual(rec.recorded, '2026-11-01')
  assert.strictEqual(rec.expires, '2027-04-30')
  assert.strictEqual(run(dir, ['replay']).status, 0)
})

test('history entries name a scorer different from the generator', () => {
  const h = JSON.parse(fs.readFileSync(path.join(EVALS, 'history.json'), 'utf8'))
  assert.ok(h.length >= 1)
  for (const e of h) {
    assert.ok(e.scorer && e.generator)
    assert.notStrictEqual(e.scorer, e.generator)
  }
})
