'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { ROOT, read, exists, section, walk } = require('./lib.js')

function titles(dir, rx) {
  const out = new Set()
  for (const f of walk(path.join(ROOT, dir), (p) => p.endsWith('.test.js') && (dir !== 'conformance' || path.dirname(p) === path.join(ROOT, 'conformance')))) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(rx)) out.add(m[1])
  }
  return out
}

test('[SEC-THREAT-MODEL] every threat has a measure and a test that exists or is tracked as pending', () => {
  assert.ok(exists('docs/threat-model.md'), 'docs/threat-model.md is missing')
  const table = section(read('docs/threat-model.md'), 'Threats')
  assert.ok(table, 'add a "Threats" section with a table')
  const rows = table.split('\n').filter((l) => /^\|\s*TM-\d+/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()))
  assert.ok(rows.length >= 8, 'list at least the eight core threats')
  const sec = titles('conformance/security', /test\('\[(SEC-[A-Z0-9-]+)\]/g)
  const sdm = titles('conformance', /(?:must\('|test\(`\[)(SDM-\d{3})/g)
  const todo = exists('security/TODO-T5.md') ? read('security/TODO-T5.md') : ''
  const problems = []
  for (const [id, threat, measure, tests] of rows) {
    if (!threat) problems.push(`${id}: no threat text`)
    if (!measure) problems.push(`${id}: no measure`)
    const refs = [...tests.matchAll(/\[((?:SEC|SDM)-[A-Z0-9-]+)\]|pending:(SEC-[A-Z0-9-]+)/g)]
    if (!refs.length) problems.push(`${id}: no test reference`)
    for (const m of refs) {
      if (m[1] && m[1].startsWith('SEC-') && !sec.has(m[1])) problems.push(`${id}: test ${m[1]} does not exist in conformance/security`)
      if (m[1] && m[1].startsWith('SDM-') && !sdm.has(m[1])) problems.push(`${id}: test ${m[1]} does not exist in conformance`)
      if (m[2] && !todo.includes(m[2])) problems.push(`${id}: pending ${m[2]} is not listed in security/TODO-T5.md`)
    }
  }
  assert.deepEqual(problems, [])
})
