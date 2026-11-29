'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { ROOT, walk, scanSource, agentToolProblems } = require('./lib.js')

const SRC = process.env.SDM_SRC ? path.resolve(process.env.SDM_SRC) : path.join(ROOT, 'src')

function tmpWith(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-sec-'))
  for (const [name, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
    fs.writeFileSync(path.join(dir, name), body)
  }
  return dir
}

test('[SEC-NOFS-SCANNER] the scanner flags every forbidden construct and passes clean code', () => {
  const bad = {
    'a.js': "const fs = require('node:fs')\n",
    'b.js': "import http from 'http'\n",
    'c.js': "const x = require(name)\n",
    'd.js': "await fetch('https://example.invalid')\n",
    'e.ts': "const cp = require('child_process')\n",
    'f.js': "const m = await import(spec)\n",
    'g.js': 'eval(input)\n',
    'h.js': 'new WebSocket(url)\n',
    'i.js': "process.binding('fs')\n",
  }
  const dir = tmpWith(bad)
  try {
    const { violations } = scanSource(dir)
    for (const f of Object.keys(bad)) assert.ok(violations.some((v) => v.startsWith(`${f}:`)), `${f} not flagged`)
    const clean = tmpWith({ 'ok.js': "const crypto = require('node:crypto')\nmodule.exports = (a) => crypto.createHash('sha256').update(a).digest('hex')\n" })
    try {
      assert.deepEqual(scanSource(clean).violations, [])
    } finally {
      fs.rmSync(clean, { recursive: true, force: true })
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('[SEC-NOFS-SOURCE] the shipped script source uses no file system, network or process module', (t) => {
  if (!fs.existsSync(SRC)) return t.todo(`no source directory at ${SRC} yet; see security/TODO-T5.md`)
  const { files, violations } = scanSource(SRC)
  assert.ok(files.length > 0, `${SRC} holds no source files`)
  assert.deepEqual(violations, [])
})

function agentDefinitions() {
  if (process.env.SDM_AGENT_DEFS) return walk(path.resolve(process.env.SDM_AGENT_DEFS), (p) => p.endsWith('.md'))
  return walk(ROOT, (p) => p.endsWith('.md') && path.basename(path.dirname(p)) === 'agents' && !p.startsWith(path.join(ROOT, 'export') + path.sep))
}

test('[SEC-AGENT-TOOLS] the tool scanner flags write-capable agents', () => {
  const dir = tmpWith({
    'w.md': '---\nname: w\ntools: Read, Write\n---\nbody\n',
    'n.md': '---\nname: n\n---\nbody\n',
    'ok.md': '---\nname: ok\ntools: Read, Grep, Glob\n---\nbody\n',
  })
  try {
    assert.equal(agentToolProblems(path.join(dir, 'w.md')).length, 1)
    assert.equal(agentToolProblems(path.join(dir, 'n.md')).length, 1)
    assert.deepEqual(agentToolProblems(path.join(dir, 'ok.md')), [])
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('[SEC-AGENT-TOOLS] every agent definition in the repository grants only Read, Grep and Glob', (t) => {
  const defs = agentDefinitions()
  if (!defs.length) return t.todo('no agent definition in the repository yet; see security/TODO-T5.md')
  assert.deepEqual(defs.flatMap(agentToolProblems), [])
})
