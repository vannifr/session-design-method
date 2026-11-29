'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { checkPortability } = require('../../scripts/portability-check.js')

const ROOT = path.join(__dirname, '..', '..')
const CI = 'jobs:\n  compat:\n    strategy:\n      matrix:\n        node: [18, 22]\n    steps:\n      - run: npm run conformance:all\n'
const COMPAT = '| Node | 18 or newer |\n| Claude Code | per release |\n'

function fixture(overrides = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-port-'))
  const files = {
    'package.json': JSON.stringify({ engines: { node: '>=18' } }),
    'spec/COMPATIBILITY.md': COMPAT,
    'spec/SPEC.md': '# Spec\n',
    '.github/workflows/ci.yml': CI,
    'adapters/workflow-tool/index.js': '',
    'adapters/node-runner/index.js': '',
    'adapters/common/bridge.js': '',
    ...Object.fromEntries(['args', 'config', 'gate-status', 'result'].map((n) => [`schemas/${n}.schema.json`, '{}'])),
    ...overrides,
  }
  for (const [rel, text] of Object.entries(files)) {
    if (text === null) continue
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    fs.writeFileSync(path.join(dir, rel), text)
  }
  return dir
}

const errorsOf = (overrides) => checkPortability(fixture(overrides)).join('\n')

test('portability: the repository passes', () => {
  assert.deepEqual(checkPortability(ROOT), [])
})

test('portability: the fixture baseline passes', () => {
  assert.deepEqual(checkPortability(fixture()), [])
})

test('portability: a node matrix without the engines minimum fails', () => {
  assert.match(errorsOf({ '.github/workflows/ci.yml': CI.replace('[18, 22]', '[20, 22]') }), /engines minimum 18/)
})

test('portability: a single-version matrix fails', () => {
  assert.match(errorsOf({ '.github/workflows/ci.yml': CI.replace('[18, 22]', '[18]') }), /fewer than two/)
})

test('portability: a compat job that does not run conformance fails', () => {
  assert.match(errorsOf({ '.github/workflows/ci.yml': CI.replace('conformance:all', 'build') }), /does not run conformance:all/)
})

test('portability: a platform matrix out of step with the engines range fails', () => {
  assert.match(errorsOf({ 'spec/COMPATIBILITY.md': '| Node | 16 or newer |\n| Claude Code | x |\n' }), /does not state Node 18/)
  assert.match(errorsOf({ 'spec/COMPATIBILITY.md': '| Node | 18 or newer |\n' }), /no Claude Code row/)
})

test('portability: a missing adapter fails', () => {
  assert.match(errorsOf({ 'adapters/node-runner/index.js': null }), /adapters\/node-runner is incomplete/)
})

test('portability: a method file that refers to the implementation fails', () => {
  assert.match(errorsOf({ 'spec/SPEC.md': 'see src/core/types.ts\n' }), /refers to the implementation/)
  assert.match(errorsOf({ 'schemas/args.schema.json': '{"$comment":"require(x)"}' }), /refers to the implementation/)
})
