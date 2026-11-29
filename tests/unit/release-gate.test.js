'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const script = path.join(__dirname, '..', '..', 'scripts', 'release-gate.py')

function fixture(skip) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rg-'))
  const git = (...a) => spawnSync('git', a, { cwd: dir })
  git('init', '-q')
  for (const f of ['CITATION.cff', 'GOVERNANCE.md', 'SECURITY.md', 'CONTRIBUTING.md', 'LICENSE']) fs.writeFileSync(path.join(dir, f), 'x')
  git('add', '-A')
  git('-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '--allow-empty', '-m', 'x')
  const sha = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' }).stdout.trim()
  fs.mkdirSync(path.join(dir, 'release', 'evidence'), { recursive: true })
  const ev = (n, v) => fs.writeFileSync(path.join(dir, 'release', 'evidence', n), JSON.stringify(v))
  ev('ci-head.json', { sha, status: 'success' })
  ev('reviews.json', { reviews: [
    { family: 'opus', reviewer: 'verify-work', report: 'a.md', verdict: 'pass', sha },
    { family: 'glm', reviewer: 'second-opinion', report: 'b.md', verdict: 'pass', sha },
  ] })
  const c = {}
  for (const k of ['author-credit', 'demo-readthrough', 'traceability-check', 'irreversible-confirmation']) c[k] = { by: 'h', date: '2026-01-01', note: 'n' }
  ev('confirmations.json', c)
  const commit = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    fs.writeFileSync(path.join(dir, rel), text)
    git('add', '-A')
    git('-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '-m', 'y')
  }
  return { dir, sha, ev, skip, commit }
}

const run = (dir) => spawnSync('python3', ['-I', script, '--root', dir, '--skip-live'], { encoding: 'utf8' })

test('a complete evidence set passes', () => {
  assert.strictEqual(run(fixture().dir).status, 0)
})

test('an empty root fails and lists every missing proof', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rg-'))
  const r = run(dir)
  assert.strictEqual(r.status, 1)
  for (const m of ['ci-head', 'review-opus-pass', 'review-second-family-pass', 'confirmation:author-credit', 'standard-element:LICENSE']) assert.ok(r.stdout.includes('missing: ' + m), m)
})

for (const [name, mutate, line] of [
  ['ci', (f) => f.ev('ci-head.json', { sha: f.sha, status: 'failure' }), 'ci-head'],
  ['ci-sha', (f) => f.ev('ci-head.json', { sha: 'abc', status: 'success' }), 'ci-head'],
  ['opus', (f) => f.ev('reviews.json', { reviews: [{ family: 'glm', reviewer: 's', report: 'b', verdict: 'pass', sha: f.sha }] }), 'review-opus-pass'],
  ['second family', (f) => f.ev('reviews.json', { reviews: [{ family: 'opus', reviewer: 'v', report: 'a', verdict: 'pass', sha: f.sha }] }), 'review-second-family-pass'],
  ['fail verdict', (f) => f.ev('reviews.json', { reviews: [{ family: 'opus', reviewer: 'v', report: 'a', verdict: 'fail', sha: f.sha }, { family: 'glm', reviewer: 's', report: 'b', verdict: 'pass', sha: f.sha }] }), 'review-opus-pass'],
  ['missing ci sha', (f) => f.ev('ci-head.json', { status: 'success' }), 'ci-head'],
  ['missing review sha', (f) => f.ev('reviews.json', { reviews: [{ family: 'opus', reviewer: 'v', report: 'a', verdict: 'pass' }, { family: 'glm', reviewer: 's', report: 'b', verdict: 'pass' }] }), 'review-opus-pass'],
  ['symbolic ci sha HEAD', (f) => f.ev('ci-head.json', { sha: 'HEAD', status: 'success' }), 'ci-head'],
  ['symbolic ci sha origin/main', (f) => f.ev('ci-head.json', { sha: 'origin/main', status: 'success' }), 'ci-head'],
  ['abbreviated ci sha', (f) => f.ev('ci-head.json', { sha: f.sha.slice(0, 12), status: 'success' }), 'ci-head'],
  ['unknown review sha', (f) => f.ev('reviews.json', { reviews: [{ family: 'opus', reviewer: 'v', report: 'a', verdict: 'pass', sha: 'deadbeef' }, { family: 'glm', reviewer: 's', report: 'b', verdict: 'pass', sha: f.sha }] }), 'review-opus-pass'],
  ['non-evidence change after the proof sha', (f) => f.commit('src-change.txt', 'x'), 'ci-head'],
  ['non-evidence change after the review sha', (f) => f.commit('src-change.txt', 'x'), 'review-opus-pass'],
  ['confirmation', (f) => f.ev('confirmations.json', {}), 'confirmation:irreversible-confirmation'],
  ['standard element', (f) => fs.rmSync(path.join(f.dir, 'SECURITY.md')), 'standard-element:SECURITY.md'],
]) {
  test(`must-fail: ${name}`, () => {
    const f = fixture()
    mutate(f)
    const r = run(f.dir)
    assert.strictEqual(r.status, 1)
    assert.ok(r.stdout.includes('missing: ' + line), r.stdout)
  })
}

test('evidence files committed after the proof sha still pass', () => {
  const f = fixture()
  f.commit('release/evidence/extra.json', '{}')
  assert.strictEqual(run(f.dir).status, 0)
})

test('a mixed commit of evidence and other files fails', () => {
  const f = fixture()
  f.commit('release/evidence/extra.json', '{}')
  f.commit('other.txt', 'x')
  const r = run(f.dir)
  assert.strictEqual(r.status, 1)
  assert.ok(r.stdout.includes('missing: ci-head'), r.stdout)
})

test('live mode without LEAKGATE_TERMS exits 2', () => {
  const env = { ...process.env }
  delete env.LEAKGATE_TERMS
  const r = spawnSync('python3', ['-I', script, '--root', fixture().dir], { encoding: 'utf8', env })
  assert.strictEqual(r.status, 2)
})

test('a fable review counts as the top-tier review next to a second family', () => {
  const f = fixture()
  f.ev('reviews.json', { reviews: [
    { family: 'fable', reviewer: 'verify-work', report: 'a.md', verdict: 'pass', sha: f.sha },
    { family: 'glm', reviewer: 'second-opinion', report: 'b.md', verdict: 'pass', sha: f.sha },
  ] })
  assert.strictEqual(run(f.dir).status, 0)
})

test('opus and fable alone do not count as a second family', () => {
  const f = fixture()
  f.ev('reviews.json', { reviews: [
    { family: 'fable', reviewer: 'verify-work', report: 'a.md', verdict: 'pass', sha: f.sha },
    { family: 'opus', reviewer: 'verify-work', report: 'b.md', verdict: 'pass', sha: f.sha },
  ] })
  const r = run(f.dir)
  assert.strictEqual(r.status, 1)
  assert.ok(r.stdout.includes('missing: review-second-family-pass'), r.stdout)
})
