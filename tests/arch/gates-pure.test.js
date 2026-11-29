'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const { root, listTs, importsOf } = require('./support')

const pure = [...listTs('src/gates'), ...listTs('src/routing')]

test('gates and routing exist', () => {
  assert.ok(pure.length >= 4)
})

test('gates and routing import only core modules and each other', () => {
  for (const file of pure) {
    for (const spec of importsOf(file)) {
      assert.ok(/^\.\.?\//.test(spec), `${file} imports package ${spec}`)
      assert.ok(!/orchestrator|adapters|ports/.test(spec), `${file} imports ${spec}`)
    }
  }
})

test('gates and routing hold no clock, randomness, I/O or global state', () => {
  const banned = [/\bDate\b/, /Math\.random/, /\bprocess\b/, /\bfetch\(/, /\brequire\(/, /\bconsole\./, /\bsetTimeout\b/, /^let\s/m, /\bglobalThis\b/]
  for (const file of pure) {
    const text = fs.readFileSync(path.join(root, file), 'utf8')
    for (const re of banned) assert.ok(!re.test(text), `${file} matches ${re}`)
  }
})

test('gates are deterministic and do not mutate their input', () => {
  const lib = require(path.join(root, 'dist', 'lib.cjs'))
  const inc = { depth: 'dirt', blocks: [], dod: {}, cutProposals: [], assumptions: [], humanGate: {}, refused: [], guard: { checks: [] } }
  const ctx = { engagement: 'cfp', pendingYou: [], guardEnabled: true, artifacts: {} }
  const before = JSON.stringify([inc, ctx])
  const a = lib.computeAutonomousGate(inc, ctx)
  const b = lib.computeAutonomousGate(inc, ctx)
  assert.deepStrictEqual(a, b)
  assert.strictEqual(JSON.stringify([inc, ctx]), before)
})
