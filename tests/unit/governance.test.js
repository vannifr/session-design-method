'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..', '..')
const required = [
  ['Model', /decides/i],
  ['Support', /No support is promised/],
  ['Releases', /signed tag/],
  ['End of life', /archived/],
  ['Continuity', /fork/]
]

function missing(text) {
  const out = []
  for (const [heading, pattern] of required) {
    const m = text.match(new RegExp('^## ' + heading + '\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))', 'm'))
    if (!m || !pattern.test(m[1])) out.push(heading)
  }
  return out
}

test('governance: GOVERNANCE.md states every required policy', () => {
  const text = fs.readFileSync(path.join(root, 'GOVERNANCE.md'), 'utf8')
  assert.deepStrictEqual(missing(text), [])
})

test('governance: a missing policy statement is reported', () => {
  const text = fs.readFileSync(path.join(root, 'GOVERNANCE.md'), 'utf8')
  assert.deepStrictEqual(missing(text.replace('No support is promised', 'Support is possible')), ['Support'])
  assert.deepStrictEqual(missing(text.replace(/^## End of life\n/m, '## Other\n')), ['End of life'])
})
