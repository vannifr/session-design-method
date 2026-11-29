'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const { root, run } = require('./support')

const rules = require(path.join(root, '.dependency-cruiser.cjs')).forbidden.map((r) => r.name)

test('the layer rules are all configured and fail the build on violation', () => {
  for (const name of ['no-circular', 'core-never-imports-adapters', 'phases-do-not-import-each-other', 'pure-modules-use-no-node-builtins', 'no-npm-runtime-dependencies']) {
    assert.ok(rules.includes(name), name)
  }
  for (const r of require(path.join(root, '.dependency-cruiser.cjs')).forbidden) assert.strictEqual(r.severity, 'error')
})

test('depcruise passes', () => {
  const r = run('npx', ['depcruise', 'src', '--config', '.dependency-cruiser.cjs'])
  assert.strictEqual(r.status, 0, r.stdout + r.stderr)
})

test('every module stays within the size limit', () => {
  const limit = JSON.parse(fs.readFileSync(path.join(root, 'scripts/size-limit.json'), 'utf8'))
  const { listTs } = require('./support')
  for (const file of listTs('src')) {
    const lines = fs.readFileSync(path.join(root, file), 'utf8').split('\n').length
    const max = limit.exceptions[file] || limit.maxLines
    assert.ok(lines <= max, `${file} has ${lines} lines, limit ${max}`)
  }
})

test('the bundle has no imports and starts with the meta literal', () => {
  const text = fs.readFileSync(path.join(root, 'dist/session-design-method.js'), 'utf8')
  assert.ok(text.startsWith('export const meta ='))
  assert.ok(!/^\s*import\s/m.test(text))
  assert.ok(!/\brequire\(/.test(text))
})
