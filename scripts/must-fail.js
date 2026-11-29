'use strict'

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const ROOT = path.join(__dirname, '..')
const node = (args) => spawnSync(process.execPath, args, { encoding: 'utf8' })
const results = []
const { lockedFiles } = require('./lock-check.js')
const GIT_ENV = { ...process.env, GIT_AUTHOR_NAME: 'vannifr', GIT_AUTHOR_EMAIL: 'vannifr@example.invalid', GIT_COMMITTER_NAME: 'vannifr', GIT_COMMITTER_EMAIL: 'vannifr@example.invalid' }

function expectFailure(name, r) {
  const ok = r.status !== 0 && r.status !== null
  results.push({ name, ok, code: r.status })
  console.log(`must-fail: ${name}: exit ${r.status} ${ok ? '(proven)' : '(NOT proven)'}`)
}

function expectSuccess(name, r) {
  const ok = r.status === 0
  results.push({ name, ok, code: r.status })
  console.log(`must-fail: ${name}: exit ${r.status} ${ok ? '(as expected)' : '(UNEXPECTED)'}`)
}

function git(dir, ...args) {
  const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', env: GIT_ENV })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`)
  return r.stdout.trim()
}

function commitFiles(dir, files) {
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    fs.writeFileSync(path.join(dir, rel), body)
  }
  git(dir, 'add', '-A')
  git(dir, 'commit', '-q', '-m', 'test')
  return git(dir, 'rev-parse', 'HEAD')
}

function historyCase(tmp, name, commits, expectFail, exceptions, expectCode) {
  const dir = path.join(tmp, `hist-${name.replace(/[^a-z]/gi, '-')}`)
  fs.mkdirSync(dir)
  git(dir, 'init', '-q')
  const base = commitFiles(dir, { 'README.md': 'base\n' })
  const shas = commits.map((files) => commitFiles(dir, files))
  if (exceptions) {
    fs.mkdirSync(path.join(dir, 'conformance'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'conformance', 'LOCK-HISTORY-EXCEPTIONS'), exceptions(shas))
  }
  const r = node([path.join(__dirname, 'lock-check.js'), '--history', '--root', dir, '--baseline', base])
  if (expectCode !== undefined) {
    const ok = r.status === expectCode
    results.push({ name, ok, code: r.status })
    console.log(`must-fail: ${name}: exit ${r.status} ${ok ? '(proven)' : '(NOT proven)'}`)
  } else if (expectFail) expectFailure(name, r)
  else expectSuccess(name, r)
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true })
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name)
    const d = path.join(dst, e.name)
    if (e.isDirectory()) copyDir(s, d)
    else fs.copyFileSync(s, d)
  }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-mustfail-'))
try {
  const spec = fs.readFileSync(path.join(ROOT, 'spec', 'SPEC.md'), 'utf8')
  const mutatedSpec = path.join(tmp, 'SPEC.md')
  fs.writeFileSync(mutatedSpec, `${spec}\n- **SDM-999** [Core] An uncovered requirement MUST fail the coverage check.\n`)
  expectFailure('an uncovered MUST id fails must-coverage', node([path.join(__dirname, 'must-coverage.js'), '--spec', mutatedSpec]))

  const noMust = path.join(tmp, 'SPEC-weak.md')
  fs.writeFileSync(noMust, spec.split('\n').map((l) => (l.startsWith('- **SDM-001**') ? l.replace(/\bMUST\b/g, 'should') : l)).join('\n'))
  expectFailure('a requirement without MUST fails must-coverage', node([path.join(__dirname, 'must-coverage.js'), '--spec', noMust]))

  const rootCopy = path.join(tmp, 'root')
  for (const d of ['conformance', 'schemas', 'scripts', 'golden']) copyDir(path.join(ROOT, d), path.join(rootCopy, d))
  copyDir(path.join(ROOT, 'spec'), path.join(rootCopy, 'spec'))
  const lockCheck = path.join(__dirname, 'lock-check.js')
  expectSuccess('the untouched copy passes lock-check', node([lockCheck, '--root', rootCopy]))
  const extra = path.join(rootCopy, 'conformance', 'extra.test.js')
  fs.writeFileSync(extra, 'module.exports = 1\n')
  expectFailure('an added conformance file fails lock-check', node([lockCheck, '--root', rootCopy]))
  fs.unlinkSync(extra)
  const lockFile = path.join(rootCopy, 'conformance', 'LOCK')
  const lockBody = fs.readFileSync(lockFile)
  fs.unlinkSync(lockFile)
  expectFailure('a missing LOCK fails lock-check', node([lockCheck, '--root', rootCopy]))
  fs.writeFileSync(lockFile, lockBody)
  const locked = lockedFiles(ROOT)
  for (const rel of locked) {
    const f = path.join(rootCopy, rel)
    const orig = fs.readFileSync(f)
    fs.appendFileSync(f, '\n')
    const r = node([path.join(__dirname, 'lock-check.js'), '--root', rootCopy])
    fs.writeFileSync(f, orig)
    if (r.status === 0 || r.status === null) {
      results.push({ name: `lock covers ${rel}`, ok: false, code: r.status })
      console.log(`must-fail: a change to ${rel} did not fail lock-check (NOT proven)`)
    }
  }
  console.log(`must-fail: a change to each of ${locked.length} locked files fails lock-check`)

  historyCase(tmp, 'locked files and src in one commit fail the history check', [{ 'schemas/x.json': '{}\n', 'src/a.js': 'a\n' }], true)
  historyCase(tmp, 'a lock commit with other files fails the history check', [{ 'conformance/LOCK': 'x\n', 'docs.md': 'd\n' }], true)
  historyCase(tmp, 'separate commits pass the history check', [{ 'schemas/x.json': '{}\n' }, { 'src/a.js': 'a\n' }, { 'conformance/LOCK': 'x\n' }], false)

  const mixed = [{ 'schemas/x.json': '{}\n', 'src/a.js': 'a\n' }]
  historyCase(tmp, 'an unlisted mixed commit fails when the exception list names another sha', mixed, true, () => `${'a'.repeat(40)} some other commit\n`)
  historyCase(tmp, 'a listed mixed commit passes the history check', mixed, false, (s) => `${s[0]} reviewed mixed commit\n`)
  historyCase(tmp, 'a pattern line in the exception list exits 2', mixed, true, () => `${'a'.repeat(7)}* pattern\n`, 2)
  historyCase(tmp, 'a short sha in the exception list exits 2', mixed, true, (s) => `${s[0].slice(0, 7)} short\n`, 2)
  historyCase(tmp, 'a missing reason in the exception list exits 2', mixed, true, (s) => `${s[0]}\n`, 2)

  const stubbed = path.join(tmp, 'unsupported-adapter.js')
  fs.writeFileSync(stubbed, "module.exports = { name: 'unsupported', level: 'Full', implementationVersion: '0', limits: { agentCallCap: 60, sliceCaps: { dirt: 6, cobblestone: 12, asphalt: 22 } }, supports: () => false, run: () => ({ spec: '1.0' }) }\n")
  const noop = path.join(tmp, 'noop-adapter.js')
  fs.writeFileSync(noop, "module.exports = { name: 'noop', level: 'Full', implementationVersion: '0', limits: { agentCallCap: 60, sliceCaps: { dirt: 6, cobblestone: 12, asphalt: 22 } }, supports: () => true, run: async () => ({}) }\n")
  for (const [label, file] of [['an adapter that supports nothing', stubbed], ['an adapter whose run does nothing', noop]]) {
    expectFailure(`conformance fails for ${label}`, spawnSync(process.execPath, ['--test', path.join(ROOT, 'conformance') + path.sep], { encoding: 'utf8', env: { ...process.env, SDM_ADAPTER: file } }))
  }

  const stub = fs.readFileSync(path.join(ROOT, 'conformance', 'stub-adapter.js'), 'utf8')
  const mutants = [
    ['a read-only violation', 'readOnly: true', 'readOnly: false'],
    ['a wrong call ceiling', 'agentCallCap: 60', 'agentCallCap: 61'],
    ['a wrong slice ceiling', 'dirt: 6, cobblestone', 'dirt: 7, cobblestone'],
    ['a write through env.io', '  let increment = null\n', "  if (env.io) env.io.write('x', 'y')\n  let increment = null\n"],
    ['a dropped gate verdict', "passesGate === true ? 'pass' : 'fail'", "'pass'"],
    ['an agent granted a write tool', "toolSet: ['Read', 'Grep', 'Glob']", "toolSet: ['Read', 'Grep', 'Glob', 'Write']"],
  ]
  for (const [label, from, to] of mutants) {
    if (!stub.includes(from)) throw new Error(`mutant source text missing: ${from}`)
    const file = path.join(tmp, `mutant-${label.replace(/ /g, '-')}.js`)
    fs.writeFileSync(file, stub.replace(from, to).split("path.join(__dirname, '..', ").join(`path.join(${JSON.stringify(ROOT)}, `))
    const r = spawnSync(process.execPath, ['--test', path.join(ROOT, 'conformance') + path.sep], { encoding: 'utf8', env: { ...process.env, SDM_ADAPTER: file } })
    expectFailure(`conformance fails for ${label}`, r)
  }

  for (const dir of ['workflow-tool', 'node-runner']) {
    const real = path.join(ROOT, 'adapters', dir)
    if (!fs.existsSync(path.join(real, 'index.js'))) continue
    const wrappers = [
      ['writes through env.io', `const a = require(${JSON.stringify(real)})\nmodule.exports = { ...a, run: async (args, env) => { if (env && env.io) env.io.write('x', 'y'); return a.run(args, env) } }\n`],
      ['grants a write tool', `const a = require(${JSON.stringify(real)})\nmodule.exports = { ...a, toolSet: [...a.toolSet, 'Write'] }\n`],
      ['drops every failing gate', `const a = require(${JSON.stringify(real)})\nmodule.exports = { ...a, run: async (args, env) => { const r = await a.run(args, env); return { ...r, gates: r.gates.map((g) => ({ ...g, status: 'pass' })) } } }\n`],
    ]
    for (const [label, body] of wrappers) {
      const file = path.join(tmp, `real-${dir}-${label.replace(/ /g, '-')}.js`)
      fs.writeFileSync(file, body)
      expectFailure(`conformance fails for the ${dir} adapter when it ${label}`, spawnSync(process.execPath, ['--test', path.join(ROOT, 'conformance') + path.sep], { encoding: 'utf8', env: { ...process.env, SDM_ADAPTER: file } }))
    }
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}

const bad = results.filter((r) => !r.ok)
process.exit(bad.length ? 1 : 0)
