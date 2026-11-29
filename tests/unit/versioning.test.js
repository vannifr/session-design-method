'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { checkVersioning } = require('../../scripts/versioning-check.js')

const ROOT = path.join(__dirname, '..', '..')
const CHANGELOG = '# Changelog\n\n## [Unreleased]\n\n## [1.1.0] - 2026-02-01\n\n## [1.0.0] - 2026-01-01\n'
const COMPAT = 'Specification: `spec: 1.0`. Semantic versioning applies.\n\n## Deprecation\n'

function fixture(overrides = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-ver-'))
  const files = { 'CHANGELOG.md': CHANGELOG, 'spec/COMPATIBILITY.md': COMPAT, 'spec/SPEC.md': '---\nspec: 1.0\n---\n', ...overrides }
  for (const [rel, text] of Object.entries(files)) {
    if (text === null) continue
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    fs.writeFileSync(path.join(dir, rel), text)
  }
  return dir
}

const errorsOf = (overrides) => checkVersioning(fixture(overrides)).join('\n')

test('versioning: the repository passes', () => {
  assert.deepEqual(checkVersioning(ROOT), [])
})

test('versioning: the fixture baseline passes', () => {
  assert.deepEqual(checkVersioning(fixture()), [])
})

test('versioning: a changelog without Unreleased or with a malformed heading fails', () => {
  assert.match(errorsOf({ 'CHANGELOG.md': '# Changelog\n\n## [1.0.0] - 2026-01-01\n' }), /\[Unreleased\] section/)
  assert.match(errorsOf({ 'CHANGELOG.md': CHANGELOG + '\n## 0.9\n' }), /malformed heading/)
  assert.match(errorsOf({ 'CHANGELOG.md': CHANGELOG.replace(' - 2026-01-01', '') }), /no date/)
})

test('versioning: versions out of order fail', () => {
  assert.match(errorsOf({ 'CHANGELOG.md': '# C\n\n## [Unreleased]\n\n## [1.0.0] - 2026-01-01\n\n## [1.1.0] - 2026-02-01\n' }), /descending/)
})

test('versioning: missing semver or deprecation text in the compatibility notes fails', () => {
  assert.match(errorsOf({ 'spec/COMPATIBILITY.md': '`spec: 1.0`\n\n## Deprecation\n' }), /semantic versioning/)
  assert.match(errorsOf({ 'spec/COMPATIBILITY.md': 'Semantic versioning. `spec: 1.0`\n' }), /no Deprecation section/)
})

test('versioning: a spec version that differs between the spec and the notes fails', () => {
  assert.match(errorsOf({ 'spec/SPEC.md': 'spec: 2.0\n' }), /different spec version/)
})

test('versioning: a major release without a migration guide fails', () => {
  const changelog = '# C\n\n## [Unreleased]\n\n## [2.0.0] - 2026-03-01\n\n## [1.0.0] - 2026-01-01\n'
  assert.match(errorsOf({ 'CHANGELOG.md': changelog }), /no migration guide docs\/migration\/v2\.md/)
  assert.deepEqual(checkVersioning(fixture({ 'CHANGELOG.md': changelog, 'docs/migration/v2.md': '# v2\n' })), [])
})
