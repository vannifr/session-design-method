'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { checkSupplyChain } = require('../../scripts/supply-chain-check.js')

const ROOT = path.join(__dirname, '..', '..')
const SHA = 'a'.repeat(40)
const CI = 'run: npm ci\nrun: npm audit\nrun: node scripts/sbom.js x\nrun: docker run gitleaks\n'

function fixture(overrides = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-supply-'))
  fs.mkdirSync(path.join(dir, '.github', 'workflows'), { recursive: true })
  const files = {
    'package.json': JSON.stringify({ devDependencies: { a: '1.0.0', h: `git+https://example.invalid/h.git#${SHA}` }, dependencies: { b: '^2.0.0' } }),
    'package-lock.json': JSON.stringify({ packages: { '': {}, 'node_modules/a': { resolved: 'https://registry.invalid/a.tgz', integrity: 'sha512-x' }, 'node_modules/h': { resolved: `git+https://example.invalid/h.git#${SHA}` } } }),
    '.github/workflows/ci.yml': CI,
    ...overrides,
  }
  for (const [rel, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, rel), text)
  return dir
}

test('supply-chain: the repository passes', () => {
  assert.deepEqual(checkSupplyChain(ROOT), [])
})

test('supply-chain: the fixture baseline passes', () => {
  assert.deepEqual(checkSupplyChain(fixture()), [])
})

test('supply-chain: a missing lockfile fails', () => {
  const dir = fixture()
  fs.rmSync(path.join(dir, 'package-lock.json'))
  assert.match(checkSupplyChain(dir).join('\n'), /package-lock\.json is missing/)
})

test('supply-chain: a lock entry without integrity fails', () => {
  const lock = { packages: { 'node_modules/a': { resolved: 'https://registry.invalid/a.tgz' } } }
  assert.match(checkSupplyChain(fixture({ 'package-lock.json': JSON.stringify(lock) })).join('\n'), /no integrity hash/)
})

test('supply-chain: a git+ssh or unpinned git dependency fails', () => {
  const ssh = { packages: { 'node_modules/h': { resolved: `git+ssh://git@example.invalid/h.git#${SHA}` } } }
  assert.match(checkSupplyChain(fixture({ 'package-lock.json': JSON.stringify(ssh) })).join('\n'), /git\+ssh/)
  const loose = { packages: { 'node_modules/h': { resolved: 'git+https://example.invalid/h.git#main' } } }
  assert.match(checkSupplyChain(fixture({ 'package-lock.json': JSON.stringify(loose) })).join('\n'), /not pinned to a commit/)
})

test('supply-chain: a floating devDependency fails', () => {
  const pkg = { devDependencies: { a: '^1.0.0' } }
  assert.match(checkSupplyChain(fixture({ 'package.json': JSON.stringify(pkg) })).join('\n'), /not pinned exactly/)
})

test('supply-chain: dropping a CI step fails', () => {
  for (const step of ['npm ci', 'npm audit', 'scripts/sbom.js', 'gitleaks']) {
    const ci = CI.replace(step, 'removed')
    assert.match(checkSupplyChain(fixture({ '.github/workflows/ci.yml': ci })).join('\n'), /no longer/, step)
  }
})
