'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const { root } = require('./support')
const { score } = require('../../scripts/mutation-gate')

const threshold = JSON.parse(fs.readFileSync(path.join(root, 'scripts/mutation-threshold.json'), 'utf8'))
const stryker = JSON.parse(fs.readFileSync(path.join(root, 'stryker.conf.json'), 'utf8'))

test('the stryker break threshold equals the committed floor', () => {
  assert.strictEqual(stryker.thresholds.break, threshold.break)
  assert.ok(threshold.break >= 70)
})

test('stryker mutates the gates and routing and runs the unit tests', () => {
  assert.deepStrictEqual(stryker.mutate, threshold.scope)
  assert.match(stryker.commandRunner.command, /tests\/unit/)
})

test('the score function counts killed and timed-out mutants', () => {
  const report = { files: { a: { mutants: [{ status: 'Killed' }, { status: 'Timeout' }, { status: 'Survived' }, { status: 'Ignored' }, { status: 'NoCoverage' }] } } }
  assert.strictEqual(score(report), 50)
  assert.strictEqual(score({ files: {} }), 0)
})

test('the latest report meets the floor when present', (t) => {
  const file = path.join(root, 'reports/mutation/mutation.json')
  if (!fs.existsSync(file)) return t.skip('no report; run npm run mutation')
  assert.ok(score(JSON.parse(fs.readFileSync(file, 'utf8'))) >= threshold.break)
})
