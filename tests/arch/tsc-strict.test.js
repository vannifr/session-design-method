'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const { root, run } = require('./support')

test('tsconfig is strict', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'tsconfig.json'), 'utf8'))
  assert.strictEqual(cfg.compilerOptions.strict, true)
  assert.strictEqual(cfg.compilerOptions.noEmit, true)
})

test('tsc passes over src', () => {
  const r = run('npx', ['tsc', '-p', '.'])
  assert.strictEqual(r.status, 0, r.stdout + r.stderr)
})

test('the source files are TypeScript only', () => {
  const { listTs } = require('./support')
  assert.ok(listTs('src').length > 5)
  const stray = fs.readdirSync(path.join(root, 'src')).filter((f) => /\.(js|mjs|cjs)$/.test(f))
  assert.deepStrictEqual(stray, [])
})
