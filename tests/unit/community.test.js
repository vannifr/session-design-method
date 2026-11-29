'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { checkCommunity } = require('../../scripts/community-check.js')

const ROOT = path.join(__dirname, '..', '..')
const TEMPLATE = '---\nname: Bug\nabout: A bug\n---\n\n## What happened\n'
const CONFIG = 'blank_issues_enabled: false\ncontact_links:\n  - url: https://example.invalid/security/advisories/new\n'

function fixture(overrides = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-comm-'))
  const files = {
    '.github/ISSUE_TEMPLATE/bug.md': TEMPLATE,
    '.github/ISSUE_TEMPLATE/config.yml': CONFIG,
    'CODE_OF_CONDUCT.md': '# C\n\n## Enforcement\n',
    'CONTRIBUTING.md': '# Contributing\n\nSee CODE_OF_CONDUCT.md\n',
    'SECURITY.md': '# S\n\nUse private vulnerability reporting.\n',
    ...overrides,
  }
  for (const [rel, text] of Object.entries(files)) {
    if (text === null) continue
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    fs.writeFileSync(path.join(dir, rel), text)
  }
  return dir
}

const errorsOf = (overrides) => checkCommunity(fixture(overrides)).join('\n')

test('community: the repository passes', () => {
  assert.deepEqual(checkCommunity(ROOT), [])
})

test('community: the fixture baseline passes', () => {
  assert.deepEqual(checkCommunity(fixture()), [])
})

test('community: no issue template fails', () => {
  assert.match(errorsOf({ '.github/ISSUE_TEMPLATE/bug.md': null }), /no issue template/)
})

test('community: a template without front matter or sections fails', () => {
  assert.match(errorsOf({ '.github/ISSUE_TEMPLATE/bug.md': '## Only\n' }), /no front matter/)
  assert.match(errorsOf({ '.github/ISSUE_TEMPLATE/bug.md': '---\nname: B\n---\n\ntext\n' }), /no about[\s\S]*no sections|no sections[\s\S]*no about/)
})

test('community: blank issues or a missing security link fail', () => {
  assert.match(errorsOf({ '.github/ISSUE_TEMPLATE/config.yml': CONFIG.replace('false', 'true') }), /allows blank issues/)
  assert.match(errorsOf({ '.github/ISSUE_TEMPLATE/config.yml': 'blank_issues_enabled: false\n' }), /no link to private vulnerability reporting/)
  assert.match(errorsOf({ '.github/ISSUE_TEMPLATE/config.yml': null }), /config\.yml is missing/)
})

test('community: a code of conduct without enforcement or an unlinked contributing guide fails', () => {
  assert.match(errorsOf({ 'CODE_OF_CONDUCT.md': '# C\n' }), /no Enforcement section/)
  assert.match(errorsOf({ 'CODE_OF_CONDUCT.md': null }), /CODE_OF_CONDUCT\.md is missing/)
  assert.match(errorsOf({ 'CONTRIBUTING.md': '# Contributing\n' }), /does not point to the code of conduct/)
})

test('community: a security policy without private reporting fails', () => {
  assert.match(errorsOf({ 'SECURITY.md': '# S\n\nEmail us.\n' }), /no private reporting channel/)
})
