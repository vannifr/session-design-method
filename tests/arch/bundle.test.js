'use strict'
const test = require('node:test')
const assert = require('node:assert')
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { root } = require('./support')
const { build } = require('../../scripts/build')

test('two builds give the same sha256', () => {
  const a = build()
  const b = build()
  assert.strictEqual(a, b)
  const file = fs.readFileSync(path.join(root, 'dist/session-design-method.js'))
  assert.strictEqual(crypto.createHash('sha256').update(file).digest('hex'), a)
  assert.match(a, /^[0-9a-f]{64}$/)
})
