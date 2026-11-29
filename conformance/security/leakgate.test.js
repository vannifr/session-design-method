'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { REPO } = require('./lib.js')

const GATE = process.env.SDM_LEAKGATE ? path.resolve(process.env.SDM_LEAKGATE) : path.join(REPO, 'scripts', 'leakgate.py')
const TERM = ['zq', 'canary', 'phrase', '7731'].join('-')
const GIT_ENV = { ...process.env, GIT_AUTHOR_NAME: 'vannifr', GIT_AUTHOR_EMAIL: 'vannifr@example.invalid', GIT_COMMITTER_NAME: 'vannifr', GIT_COMMITTER_EMAIL: 'vannifr@example.invalid' }

function setup(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-leak-'))
  const repo = path.join(dir, 'repo')
  fs.mkdirSync(repo)
  spawnSync('git', ['-C', repo, 'init', '-q'], { env: GIT_ENV })
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(repo, name), body)
  spawnSync('git', ['-C', repo, 'add', '-A'], { env: GIT_ENV })
  spawnSync('git', ['-C', repo, 'commit', '-q', '-m', 'test'], { env: GIT_ENV })
  const terms = path.join(dir, 'terms.txt')
  fs.writeFileSync(terms, `# class: canary\n${TERM}\n`, { mode: 0o600 })
  return { dir, repo, terms }
}

function gate(repo, terms) {
  const env = { ...process.env }
  if (terms) env.LEAKGATE_TERMS = terms
  else delete env.LEAKGATE_TERMS
  return spawnSync('python3', ['-I', GATE, repo], { encoding: 'utf8', env })
}

test('[SEC-LEAK-OUTPUT] a finding is reported as class, file and line without the term', () => {
  const s = setup({ 'notes.md': `first line\nthe ${TERM} appears here\n`, 'clean.md': 'nothing\n' })
  try {
    const r = gate(s.repo, s.terms)
    assert.equal(r.status, 1)
    assert.match(r.stdout, /^FOUND class=canary at=notes\.md:2$/m)
    const all = `${r.stdout}\n${r.stderr}`.toLowerCase()
    for (const part of [TERM, 'zq-canary', 'phrase-7731', '7731']) assert.ok(!all.includes(part), `output leaks ${part.length} characters of the term`)
    assert.ok(!/clean\.md/.test(r.stdout))
    const none = gate(s.repo, path.join(s.dir, 'missing.txt'))
    assert.equal(none.status, 2)
    assert.ok(!`${none.stdout}${none.stderr}`.includes(TERM))
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true })
  }
})

test('[SEC-LEAK-PATH] a file name that contains the term is redacted in the output', () => {
  const s = setup({ [`${TERM}.md`]: `${TERM}\n` })
  try {
    const r = gate(s.repo, s.terms)
    assert.equal(r.status, 1)
    assert.match(r.stdout, /^FOUND class=canary at=<redacted>:1$/m)
    const all = `${r.stdout}\n${r.stderr}`.toLowerCase()
    assert.ok(!all.includes('zq-canary') && !all.includes('7731'))
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true })
  }
})

test('[SEC-LEAK-OUTPUT] a clean tree passes with exit 0', () => {
  const s = setup({ 'clean.md': 'nothing here\n' })
  try {
    const r = gate(s.repo, s.terms)
    assert.equal(r.status, 0)
    assert.match(r.stdout, /clean/)
  } finally {
    fs.rmSync(s.dir, { recursive: true, force: true })
  }
})
