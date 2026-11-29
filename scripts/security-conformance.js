'use strict'

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const ROOT = path.join(__dirname, '..')
const SUITE = path.join(ROOT, 'conformance', 'security') + path.sep
const results = []

function suite(env) {
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', SUITE], { encoding: 'utf8', env: { ...process.env, ...env } })
  const failed = [...`${r.stdout}`.matchAll(/^not ok \d+ - (\[SEC-[A-Z0-9-]+\])/gm)].map((m) => m[1])
  return { status: r.status, failed }
}

function record(name, ok, detail) {
  results.push({ name, ok })
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`)
}

function expectPass(name, env) {
  const r = suite(env)
  record(name, r.status === 0, `exit ${r.status}`)
}

function expectFail(name, id, env) {
  const r = suite(env)
  record(`must-fail ${name}`, r.status === 1 && r.failed.includes(id), `exit ${r.status}, failing: ${r.failed.join(' ') || 'none'}, expected ${id}`)
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true })
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (['node_modules', '.git', 'export'].includes(e.name)) continue
    const s = path.join(src, e.name)
    const d = path.join(dst, e.name)
    if (e.isDirectory()) copyDir(s, d)
    else fs.copyFileSync(s, d)
  }
}

function mutateFile(file, from, to) {
  const body = fs.readFileSync(file, 'utf8')
  if (!body.includes(from)) throw new Error(`mutation source text missing in ${path.basename(file)}: ${from}`)
  fs.writeFileSync(file, body.replace(from, to))
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-sec-'))
let n = 0
function freshRoot() {
  const dir = path.join(tmp, `root-${n++}`)
  copyDir(ROOT, dir)
  return dir
}

try {
  for (const f of ['NOTICE.md', 'docs/naming.md', 'docs/privacy.md', 'SECURITY.md']) {
    const ok = fs.existsSync(path.join(ROOT, f)) && fs.statSync(path.join(ROOT, f)).size > 0
    record(`${f} exists and is not empty`, ok)
  }

  expectPass('node --test conformance/security/ passes', {})

  const stubSrc = fs.readFileSync(path.join(ROOT, 'conformance', 'stub-adapter.js'), 'utf8').split("path.join(__dirname, '..', ").join(`path.join(${JSON.stringify(ROOT)}, `)
  const adapterMutant = (label, from, to) => {
    if (!stubSrc.includes(from)) throw new Error(`mutation source text missing: ${from}`)
    const file = path.join(tmp, `adapter-${label}.js`)
    fs.writeFileSync(file, stubSrc.replace(from, to))
    return file
  }
  expectFail('a gate verdict that ignores the agent answer', '[SEC-INJ-GATES]', { SDM_ADAPTER: adapterMutant('gate', "verdict.passesGate === true ? 'pass' : 'fail'", "'pass'") })
  expectFail('a P0 warning that hostile text can suppress', '[SEC-INJ-P0]', { SDM_ADAPTER: adapterMutant('p0', '!args.speakerInventory) warnings', 'false) warnings') })
  expectFail('an evidence gate that accepts unknown ids', '[SEC-INJ-EVIDENCE]', { SDM_ADAPTER: adapterMutant('evidence', 'p.sourceId && ids && !ids.includes(p.sourceId)', 'false') })
  expectFail('a writable agent call', '[SEC-INJ-IO]', { SDM_ADAPTER: adapterMutant('readonly', 'readOnly: true', 'readOnly: false') })
  expectFail('a call to env.io', '[SEC-INJ-IO]', { SDM_ADAPTER: adapterMutant('io', '  let increment = null\n', "  if (env.io) env.io.publish('x', 'y')\n  let increment = null\n") })

  const badSrc = path.join(tmp, 'src-bad')
  fs.mkdirSync(badSrc)
  fs.writeFileSync(path.join(badSrc, 'run.js'), "const fs = require('node:fs')\nmodule.exports = (p) => fs.readFileSync(p, 'utf8')\n")
  expectFail('script source that imports fs', '[SEC-NOFS-SOURCE]', { SDM_SRC: badSrc })
  const goodSrc = path.join(tmp, 'src-good')
  fs.mkdirSync(goodSrc)
  fs.writeFileSync(path.join(goodSrc, 'run.js'), 'module.exports = (a) => a\n')
  expectPass('clean script source passes', { SDM_SRC: goodSrc })

  const badAgents = path.join(tmp, 'agents-bad')
  fs.mkdirSync(badAgents)
  fs.writeFileSync(path.join(badAgents, 'a.md'), '---\nname: a\ntools: Read, Write\n---\nbody\n')
  expectFail('an agent definition that grants Write', '[SEC-AGENT-TOOLS]', { SDM_AGENT_DEFS: badAgents })
  const goodAgents = path.join(tmp, 'agents-good')
  fs.mkdirSync(goodAgents)
  fs.writeFileSync(path.join(goodAgents, 'a.md'), '---\nname: a\ntools: Read, Grep, Glob\n---\nbody\n')
  expectPass('a read-only agent definition passes', { SDM_AGENT_DEFS: goodAgents })

  let root = freshRoot()
  fs.writeFileSync(path.join(root, 'docs', 'privacy.md'), fs.readFileSync(path.join(root, 'docs', 'privacy.md'), 'utf8').replace(/## GDPR note[\s\S]*?(?=## No personal)/, ''))
  expectFail('privacy.md without the GDPR note', '[SEC-PRIVACY-DOC]', { SDM_ROOT: root })

  root = freshRoot()
  fs.mkdirSync(path.join(root, 'golden'), { recursive: true })
  fs.writeFileSync(path.join(root, 'golden', 'case.json'), JSON.stringify({ contact: ['maria.jansen', 'mail-provider.example.nl'].join('@') }))
  expectFail('an email address in a golden file', '[SEC-PRIVACY-EXAMPLES]', { SDM_ROOT: root })

  root = freshRoot()
  fs.writeFileSync(path.join(root, 'golden', 'case.txt'), 'call +32 475 12 34 56 for details')
  expectFail('a telephone number in a golden file', '[SEC-PRIVACY-EXAMPLES]', { SDM_ROOT: root })

  root = freshRoot()
  mutateFile(path.join(root, 'SECURITY.md'), 'Acknowledgement within 5 working days.', 'Acknowledgement as soon as possible.')
  expectFail('SECURITY.md without a response time', '[SEC-SECURITY-MD]', { SDM_ROOT: root })

  root = freshRoot()
  fs.writeFileSync(path.join(root, 'SECURITY.md'), fs.readFileSync(path.join(root, 'SECURITY.md'), 'utf8').replace(/private vulnerability reporting/gi, 'email'))
  expectFail('SECURITY.md without private reporting', '[SEC-SECURITY-MD]', { SDM_ROOT: root })

  root = freshRoot()
  fs.writeFileSync(path.join(root, 'NOTICE.md'), fs.readFileSync(path.join(root, 'NOTICE.md'), 'utf8').replace(/Van Exem|Hesius/g, 'someone'))
  expectFail('NOTICE.md without the attribution', '[SEC-NOTICE]', { SDM_ROOT: root })

  root = freshRoot()
  fs.writeFileSync(path.join(root, 'spec', 'EXTRA.md'), 'Quoted from https://unlisted-source.example.org/paper\n')
  expectFail('a cited source missing from NOTICE.md', '[SEC-NOTICE]', { SDM_ROOT: root })

  root = freshRoot()
  fs.writeFileSync(path.join(root, 'docs', 'threat-model.md'), fs.readFileSync(path.join(root, 'docs', 'threat-model.md'), 'utf8').replace('| [SEC-INJ-GATES] [SEC-INJ-P0] |', '| |'))
  expectFail('a threat without a test', '[SEC-THREAT-MODEL]', { SDM_ROOT: root })

  root = freshRoot()
  fs.writeFileSync(path.join(root, 'docs', 'threat-model.md'), fs.readFileSync(path.join(root, 'docs', 'threat-model.md'), 'utf8').replace('pending:SEC-SUPPLY', 'pending:SEC-UNTRACKED'))
  expectFail('a pending test that is not tracked', '[SEC-THREAT-MODEL]', { SDM_ROOT: root })

  const gateSrc = fs.readFileSync(path.join(ROOT, 'scripts', 'leakgate.py'), 'utf8')
  const gateMutant = (label, from, to) => {
    if (!gateSrc.includes(from)) throw new Error(`mutation source text missing: ${from}`)
    const file = path.join(tmp, `leakgate-${label}.py`)
    fs.writeFileSync(file, gateSrc.replace(from, to))
    return file
  }
  expectFail('a leakgate that prints the terms file', '[SEC-LEAK-OUTPUT]', { SDM_LEAKGATE: gateMutant('print', 'print(f"FOUND class={cls} at={where}:{line}")', 'print(f"FOUND class={cls} at={where}:{line} {open(os.environ[\'LEAKGATE_TERMS\']).read()}")') })
  expectFail('a leakgate that does not redact paths', '[SEC-LEAK-PATH]', { SDM_LEAKGATE: gateMutant('redact', '    def redact(self, where):\n', '    def redact(self, where):\n        return where\n') })
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}

const bad = results.filter((r) => !r.ok)
console.log(`security-conformance: ${results.length - bad.length}/${results.length} as expected`)
process.exit(bad.length ? 1 : 0)
