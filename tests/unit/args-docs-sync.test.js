'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { missingArgs } = require('../../scripts/args-docs-sync.js')

const ROOT = path.join(__dirname, '..', '..')
const SCHEMA = { properties: { alpha: {}, beta: {}, gamma: {} } }

test('args-docs-sync: reports schema properties absent from the doc', () => {
  assert.deepStrictEqual(missingArgs(SCHEMA, '| `alpha`, `beta` | x |'), ['gamma'])
})

test('args-docs-sync: a bare word without backticks does not count', () => {
  assert.deepStrictEqual(missingArgs(SCHEMA, '`alpha` `beta` gamma'), ['gamma'])
})

test('args-docs-sync: no gap when every property is named', () => {
  assert.deepStrictEqual(missingArgs(SCHEMA, '`alpha` `beta` `gamma`'), [])
})

test('args-docs-sync: the repository doc names every args property', () => {
  const schema = require(path.join(ROOT, 'schemas', 'args.schema.json'))
  const doc = require('node:fs').readFileSync(path.join(ROOT, 'docs', 'reference', 'cli-and-args.md'), 'utf8')
  assert.deepStrictEqual(missingArgs(schema, doc), [])
})
