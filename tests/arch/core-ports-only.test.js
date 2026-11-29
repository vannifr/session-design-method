'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const { root, listTs, importsOf, run } = require('./support')

test('the core exposes exactly the ports AgentRunner, EvidenceSource and Config', () => {
  const text = fs.readFileSync(path.join(root, 'src/ports/ports.ts'), 'utf8')
  assert.match(text, /export type AgentRunner\b/)
  assert.match(text, /export interface EvidenceSource\b/)
  assert.match(text, /export interface Config\b/)
  assert.match(text, /export interface Env\b/)
})

test('nothing below the adapters imports an adapter or the node runtime', () => {
  for (const file of listTs('src').filter((f) => !f.startsWith('src/adapters/'))) {
    for (const spec of importsOf(file)) {
      assert.ok(!/adapters/.test(spec), `${file} imports ${spec}`)
      assert.ok(!/^node:/.test(spec), `${file} imports ${spec}`)
    }
  }
})

test('the orchestrator reaches the outside world only through Env', () => {
  const text = fs.readFileSync(path.join(root, 'src/orchestrator.ts'), 'utf8')
  assert.match(text, /export async function run\(env: Env\)/)
  assert.ok(!/\bprocess\./.test(text))
  assert.ok(!/\brequire\(/.test(text))
})

test('depcruise reports no violation', () => {
  const r = run('npx', ['depcruise', 'src', '--config', '.dependency-cruiser.cjs'])
  assert.strictEqual(r.status, 0, r.stdout + r.stderr)
})
