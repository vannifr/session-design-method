'use strict'

const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '..')
const arg = (name, dflt) => {
  const i = process.argv.indexOf(name)
  return i >= 0 ? path.resolve(process.argv[i + 1]) : dflt
}
const specFile = arg('--spec', path.join(ROOT, 'spec', 'SPEC.md'))
const testDir = arg('--tests', path.join(ROOT, 'conformance'))

const must = new Map()
const problems = []
for (const line of fs.readFileSync(specFile, 'utf8').split('\n')) {
  const m = line.match(/^- \*\*(SDM-\d{3})\*\* \[(Core|Gates|Full)\] (.*)$/)
  if (!m) continue
  if (must.has(m[1])) problems.push(`${m[1]} is defined twice in the spec; keep one definition`)
  if (!/\bMUST\b/.test(m[3])) problems.push(`${m[1]} has no MUST in its text; use RFC 2119 wording`)
  must.set(m[1], m[2])
}

const runnable = new Map()
const todo = new Map()
const unknown = new Set()
for (const f of fs.readdirSync(testDir).filter((n) => n.endsWith('.test.js')).sort()) {
  const src = fs.readFileSync(path.join(testDir, f), 'utf8')
  const chunks = src.split(/\n(?=must\(|test\()/)
  for (const chunk of chunks) {
    const m = chunk.match(/^must\('(SDM-\d{3})'/) || chunk.match(/^test\(`\[(SDM-\d{3})\]/)
    if (!m) continue
    if (!must.has(m[1])) {
      unknown.add(m[1])
      continue
    }
    const isTodo = /\{ todo: /.test(chunk.slice(-200))
    const bucket = isTodo ? todo : runnable
    bucket.set(m[1], (bucket.get(m[1]) || 0) + 1)
  }
}

const uncovered = [...must.keys()].filter((id) => !runnable.has(id))
for (const id of unknown) problems.push(`a test names ${id}, which the spec does not define; remove or define it`)
for (const id of uncovered) problems.push(`${id} has no runnable test; add a test whose name contains [${id}]`)

const sum = (m) => [...m.values()].reduce((a, b) => a + b, 0)
console.log(`must ids: ${must.size}; tests: ${sum(runnable)}; todos: ${sum(todo)}; uncovered: ${uncovered.length}; unknown: ${unknown.size}`)
for (const p of problems) console.error(`must-coverage: ${p}`)
process.exit(problems.length ? 1 : 0)
