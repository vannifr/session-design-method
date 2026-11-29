'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const { count } = require('../../scripts/count-tests')
const { capture } = require('../../scripts/golden-capture')

const root = path.join(__dirname, '..', '..')

test('test case count is at least the frozen golden count', () => {
  const expected = Number(fs.readFileSync(path.join(root, 'golden', 'COUNT'), 'utf8').trim())
  assert.ok(count(path.join(root, 'tests', 'sdm.test.js')) >= expected)
})

test('every inventoried test id (titles may be scrubbed) still exists in the suite', () => {
  const inventory = JSON.parse(fs.readFileSync(path.join(root, 'golden', 'test-inventory.json'), 'utf8'))
  const text = fs.readFileSync(path.join(root, 'tests', 'sdm.test.js'), 'utf8')
  const ids = new Set([...text.matchAll(/^test\(['"]([^:'"]+):/gm)].map((m) => m[1]))
  const missing = inventory.map((e) => e.id || e.title.split(':')[0]).filter((id) => !ids.has(id))
  assert.deepStrictEqual(missing, [])
})

test('the bundle replays every golden fixture byte for byte', async () => {
  const dir = path.join(root, 'golden', 'fixtures')
  const result = await capture(path.join(root, 'dist', 'session-design-method.js'))
  const names = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort()
  assert.deepStrictEqual(Object.keys(result).sort(), names)
  for (const name of names) {
    const expected = fs.readFileSync(path.join(dir, `${name}.json`), 'utf8')
    assert.strictEqual(`${JSON.stringify(result[name], null, 2)}\n`, expected, name)
  }
})
