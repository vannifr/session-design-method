'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { checkInclusive } = require('../../scripts/inclusive-check.js')

const ROOT = path.join(__dirname, '..', '..')

function docs(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-incl-'))
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    fs.writeFileSync(path.join(dir, rel), text)
  }
  return dir
}

const errorsOf = (files) => checkInclusive(docs(files)).join('\n')

test('inclusive: the repository documentation passes', () => {
  assert.deepEqual(checkInclusive(ROOT), [])
})

test('inclusive: clean documentation passes', () => {
  assert.deepEqual(checkInclusive(docs({ 'README.md': '# A\n\n## B\n\ntext\n', 'docs/x.md': '# X\n\n## Y\n\n### Z\n' })), [])
})

test('inclusive: a non-inclusive term in prose is reported', () => {
  assert.match(errorsOf({ 'README.md': '# A\n\nAdd it to the whitelist.\n' }), /README\.md:3: non-inclusive term, use allowlist/)
  assert.match(errorsOf({ 'docs/x.md': '# X\n\nA dummy value and a sanity check.\n' }), /use placeholder[\s\S]*use confidence check|use confidence check[\s\S]*use placeholder/)
})

test('inclusive: a term inside code is not reported', () => {
  assert.equal(errorsOf({ 'README.md': '# A\n\nUse `whitelist` as the key.\n\n```\nblacklist = 1\n```\n' }), '')
})

test('inclusive: a skipped heading level is reported', () => {
  assert.match(errorsOf({ 'README.md': '# A\n\n### C\n' }), /heading level jumps from 1 to 3/)
})

test('inclusive: a missing or duplicated top-level heading is reported', () => {
  assert.match(errorsOf({ 'README.md': '## A\n' }), /found 0/)
  assert.match(errorsOf({ 'README.md': '# A\n\n# B\n' }), /found 2/)
})

test('inclusive: an image without alt text is reported', () => {
  assert.match(errorsOf({ 'README.md': '# A\n\n![](x.png)\n' }), /image without alt text/)
})
