'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { check, checkAjv, fixture, fixtureNames, adapter, run, BASE } = require('./helpers.js')

const SETS = [
  ['args', 'args.schema.json'],
  ['result', 'result.schema.json'],
  ['gate-status', 'gate-status.schema.json'],
  ['config', 'config.schema.json'],
]

for (const [dir, schema] of SETS) {
  for (const f of fixtureNames(dir)) {
    const expectValid = f.startsWith('valid-')
    test(`schema ${dir}/${f} is ${expectValid ? 'valid' : 'invalid'}`, () => {
      const value = fixture(`${dir}/${f}`)
      const r = check(schema, value)
      assert.equal(r.valid, expectValid, r.errors.join(' | '))
      const a = checkAjv(schema, value)
      assert.equal(a.valid, expectValid, `ajv: ${a.errors.join(' | ')}`)
    })
  }
}

test('adapter contract: exports name, level, versions, limits, supports and run', async () => {
  assert.equal(typeof adapter.name, 'string')
  assert.ok(['Core', 'Gates', 'Full'].includes(adapter.level))
  assert.ok(adapter.implementationVersion.length > 0)
  assert.equal(typeof adapter.supports('SDM-001'), 'boolean')
  const { result } = await run(BASE)
  assert.equal(result.spec, '1.0')
})
