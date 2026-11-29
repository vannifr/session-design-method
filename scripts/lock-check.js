'use strict'

const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { spawnSync } = require('node:child_process')

const BASELINE = '89761c2'
const LOCKED_DIRS = ['conformance', 'schemas', 'golden/fixtures']
const LOCKED_FILES = ['scripts/must-coverage.js', 'scripts/must-fail.js', 'scripts/lock-check.js', 'scripts/schema-lite.js', 'spec/SPEC.md']
const LOCK = 'conformance/LOCK'
const EXCEPTIONS = 'conformance/LOCK-HISTORY-EXCEPTIONS'

function walk(root, rel) {
  const out = []
  for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const r = `${rel}/${e.name}`
    if (e.isDirectory()) out.push(...walk(root, r))
    else out.push(r)
  }
  return out
}

function lockedFiles(root) {
  const files = [...LOCKED_FILES]
  for (const d of LOCKED_DIRS) if (fs.existsSync(path.join(root, d))) files.push(...walk(root, d))
  return files.filter((f) => f !== LOCK).sort()
}

function isLocked(rel) {
  return rel === LOCK || LOCKED_FILES.includes(rel) || LOCKED_DIRS.some((d) => rel.startsWith(`${d}/`))
}

function digest(root) {
  const h = crypto.createHash('sha256')
  for (const rel of lockedFiles(root)) {
    h.update(`${rel}\0`)
    h.update(fs.readFileSync(path.join(root, rel)))
    h.update('\0')
  }
  return h.digest('hex')
}

function git(root, args) {
  const r = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr.trim()}; run it from a full clone`)
  return r.stdout
}

function readExceptions(root) {
  const file = path.join(root, EXCEPTIONS)
  const map = new Map()
  if (!fs.existsSync(file)) return map
  fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    if (!line.trim()) return
    const m = /^([0-9a-f]{40}) (\S.*)$/.exec(line)
    if (!m) throw new Error(`${EXCEPTIONS}:${i + 1}: expected "<40-character sha> <reason>", no patterns and no empty reason`)
    map.set(m[1], m[2])
  })
  return map
}

function history(root, baseline) {
  const problems = []
  const exceptions = readExceptions(root)
  const shas = git(root, ['rev-list', '--reverse', `${baseline}..HEAD`]).split('\n').filter(Boolean)
  for (const sha of shas) {
    const files = git(root, ['diff-tree', '--root', '--no-commit-id', '--name-only', '-r', sha]).split('\n').filter(Boolean)
    const touchesLocked = files.some((f) => isLocked(f) && f !== LOCK)
    const touchesSrc = files.some((f) => f.startsWith('src/'))
    if (touchesLocked && touchesSrc && !exceptions.has(sha)) problems.push(`${sha.slice(0, 7)} changes locked files and src/ together; split it into separate commits`)
    if (files.includes(LOCK) && files.length > 1) problems.push(`${sha.slice(0, 7)} changes conformance/LOCK together with other files; commit the lock alone`)
  }
  return problems
}

function main() {
  const args = process.argv.slice(2)
  const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d)
  const root = path.resolve(opt('--root', path.join(__dirname, '..')))
  if (args.includes('--history')) {
    let problems
    try {
      problems = history(root, opt('--baseline', BASELINE))
    } catch (e) {
      console.error(`lock-check: ${e.message}`)
      return 2
    }
    for (const p of problems) console.error(`lock-check: ${p}`)
    if (!problems.length) console.log('lock-check: history ok')
    return problems.length ? 1 : 0
  }
  const actual = digest(root)
  const lock = path.join(root, LOCK)
  if (args.includes('--write')) {
    fs.writeFileSync(lock, `${actual}\n`)
    console.log(`lock-check: wrote ${actual}`)
    return 0
  }
  if (!fs.existsSync(lock)) {
    console.error('lock-check: conformance/LOCK is missing; run node scripts/lock-check.js --write')
    return 1
  }
  const expected = fs.readFileSync(lock, 'utf8').trim()
  if (expected !== actual) {
    console.error(`lock-check: locked files changed (expected ${expected.slice(0, 12)}, got ${actual.slice(0, 12)}); review the change and run node scripts/lock-check.js --write in its own commit`)
    return 1
  }
  console.log(`lock-check: ok ${actual.slice(0, 12)} (${lockedFiles(root).length} files)`)
  return 0
}

if (require.main === module) process.exit(main())
module.exports = { digest, lockedFiles }
