'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { checkLinks, checkSections, quickstart, slug } = require('../../scripts/docs-check.js')

const ROOT = path.join(__dirname, '..', '..')

function tmp(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-docs-'))
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    fs.writeFileSync(path.join(dir, rel), text)
  }
  return dir
}

test('docs-links: repository docs have no broken link or anchor', () => {
  assert.deepEqual(checkLinks(ROOT), [])
})

test('docs-links: a broken link and a missing anchor are reported', () => {
  const dir = tmp({ 'a.md': '# A\n\n[x](missing.md) [y](b.md#nope) [z](b.md#real)\n', 'b.md': '# B\n\n## Real\n' })
  const errors = checkLinks(dir)
  assert.equal(errors.length, 2)
  assert.match(errors[0] + errors[1], /missing\.md/)
  assert.match(errors[0] + errors[1], /#nope/)
})

test('docs-links: links inside code fences and inline code are ignored', () => {
  const dir = tmp({ 'a.md': '# A\n\n```\n[x](missing.md)\n```\n\n`[y](missing.md)`\n' })
  assert.deepEqual(checkLinks(dir), [])
})

test('docs-sections: required README, ROADMAP and Diataxis pages are present', () => {
  assert.deepEqual(checkSections(ROOT), [])
})

test('docs-sections: an empty tree reports every gap', () => {
  assert.ok(checkSections(tmp({ 'x.md': '' })).length >= 6)
})

test('docs-quickstart: the commands in the quickstart run and print the expected output', () => {
  assert.deepEqual(quickstart(ROOT, 'docs/tutorials/quickstart.md').errors, [])
})

test('docs-quickstart: a failing command and a missing output line are reported', () => {
  const dir = tmp({ 'q.md': '```sh quickstart\nexit 3\necho hello\n```\n\n```text expected\nbye\n```\n' })
  const errors = quickstart(dir, 'q.md').errors
  assert.equal(errors.length, 2)
})

test('docs-slug: headings map to anchors', () => {
  assert.equal(slug('What it is not'), 'what-it-is-not')
})
