'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { validate } = require('../../scripts/sbom.js')
const { excerpt } = require('../../scripts/changelog-excerpt.js')

const ROOT = path.join(__dirname, '..', '..')
const py = (script, args) => spawnSync('python3', ['-I', path.join(ROOT, 'scripts', script), ...args], { encoding: 'utf8' })
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-ci-'))

function nfrRoot(rows) {
  const dir = tmp()
  fs.mkdirSync(path.join(dir, 'docs'))
  const head = '| # | Characteristic | Requirement | Test or gate | Must-fail proof | Status | Note |\n|---|---|---|---|---|---|---|\n'
  fs.writeFileSync(path.join(dir, 'docs', 'nfr.md'), head + rows.join('\n') + '\n')
  fs.writeFileSync(path.join(dir, 'a.js'), '// TOKEN-A\n')
  fs.writeFileSync(path.join(dir, 'b.js'), '// TOKEN-B\n')
  return dir
}
const full = (overrides) => Array.from({ length: 22 }, (_, i) => overrides[i + 1] || `| ${i + 1} | c | r | - | - | pending | later |`)

test('nfr-check passes a covered row whose test and proof resolve', () => {
  const dir = nfrRoot(full({ 1: '| 1 | c | r | `a.js#TOKEN-A` | `b.js#TOKEN-B` | covered | - |' }))
  assert.strictEqual(py('nfr-check.py', ['--root', dir]).status, 0)
})

test('nfr-check fails a covered row without a test', () => {
  const dir = nfrRoot(full({ 1: '| 1 | c | r | - | `b.js#TOKEN-B` | covered | - |' }))
  assert.strictEqual(py('nfr-check.py', ['--root', dir]).status, 1)
})

test('nfr-check fails a covered row without a must-fail proof', () => {
  const dir = nfrRoot(full({ 1: '| 1 | c | r | `a.js#TOKEN-A` | `b.js#MISSING` | covered | - |' }))
  assert.strictEqual(py('nfr-check.py', ['--root', dir]).status, 1)
})

test('nfr-check fails when a requirement row is absent', () => {
  const rows = full({})
  rows.pop()
  assert.strictEqual(py('nfr-check.py', ['--root', nfrRoot(rows)]).status, 1)
})

test('nfr-check --strict fails on a pending row', () => {
  assert.strictEqual(py('nfr-check.py', ['--root', nfrRoot(full({})), '--strict']).status, 1)
})

test('the repository nfr table passes', () => {
  assert.strictEqual(py('nfr-check.py', []).status, 0)
})

function pinsRoot(file, body) {
  const dir = tmp()
  fs.mkdirSync(path.join(dir, '.github', 'workflows'), { recursive: true })
  fs.writeFileSync(path.join(dir, '.github', 'workflows', file), body)
  return dir
}

test('ci-pins-check fails an action pinned to a tag and an image without digest', () => {
  assert.strictEqual(py('ci-pins-check.py', ['--root', pinsRoot('x.yml', 'steps:\n  - uses: actions/checkout@v4\n')]).status, 1)
  assert.strictEqual(py('ci-pins-check.py', ['--root', pinsRoot('x.yml', 'steps:\n  - image: node:22\n')]).status, 1)
})

test('ci-pins-check passes sha and digest pins', () => {
  const body = `steps:\n  - uses: actions/checkout@${'a'.repeat(40)}\n  - image: node:22@sha256:${'b'.repeat(64)}\n`
  assert.strictEqual(py('ci-pins-check.py', ['--root', pinsRoot('x.yml', body)]).status, 0)
})

test('the repository workflows are pinned', () => {
  assert.strictEqual(py('ci-pins-check.py', []).status, 0)
})

test('scorecard-gate fails below the threshold and passes above it', () => {
  const dir = tmp()
  const low = path.join(dir, 'low.json')
  const high = path.join(dir, 'high.json')
  const checks = (n) => ['Pinned-Dependencies', 'Dangerous-Workflow', 'Token-Permissions', 'Binary-Artifacts', 'License'].map((name) => ({ name, score: n }))
  fs.writeFileSync(low, JSON.stringify({ score: 3, checks: checks(10) }))
  fs.writeFileSync(high, JSON.stringify({ score: 8, checks: checks(10) }))
  assert.strictEqual(py('scorecard-gate.py', [low]).status, 1)
  assert.strictEqual(py('scorecard-gate.py', [high]).status, 0)
})

test('sbom validation rejects a document without components', () => {
  assert.ok(validate({ bomFormat: 'CycloneDX', specVersion: '1.5', metadata: { component: {} }, components: [] }).length > 0)
  assert.deepStrictEqual(validate({ bomFormat: 'CycloneDX', specVersion: '1.5', metadata: { component: {} }, components: [{}] }), [])
})

test('changelog excerpt returns the section of one version only', () => {
  const text = '# Changelog\n\n## [1.1.0] - 2026-11-01\n\n- b\n\n## [1.0.0] - 2026-10-01\n\n- a\n'
  assert.strictEqual(excerpt(text, '1.0.0'), '- a\n')
  assert.strictEqual(excerpt(text, '2.0.0'), null)
})

test('root files of the repository hygiene exist', () => {
  for (const f of ['GOVERNANCE.md', 'CODE_OF_CONDUCT.md', 'CHANGELOG.md', 'SECURITY.md', 'CONTRIBUTING.md', 'LICENSE']) {
    assert.ok(fs.existsSync(path.join(ROOT, f)), f)
  }
})

const allExplained = (note) => Array.from({ length: 22 }, (_, i) => `| ${i + 1} | c | r | - | - | explained | ${note} |`)

test('nfr-check --strict passes an explained row whose note names an existing file', () => {
  assert.strictEqual(py('nfr-check.py', ['--root', nfrRoot(allExplained('result in `a.js`')), '--strict']).status, 0)
})

test('nfr-check fails an explained row whose note names no existing file', () => {
  assert.strictEqual(py('nfr-check.py', ['--root', nfrRoot(allExplained('result in `missing.md`'))]).status, 1)
})

test('nfr-check fails an explained row with a note that names no file', () => {
  assert.strictEqual(py('nfr-check.py', ['--root', nfrRoot(allExplained('later'))]).status, 1)
})

test('nfr-check fails an explained row whose note names a file outside the root', () => {
  assert.strictEqual(py('nfr-check.py', ['--root', nfrRoot(allExplained('result in `/etc/hostname`'))]).status, 1)
})

test('nfr-check names the explained rows in its output', () => {
  const r = py('nfr-check.py', ['--root', nfrRoot(allExplained('result in `a.js`'))])
  assert.match(r.stdout, /explained, not met: 1, 2/)
})
