'use strict'
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '..')

function read(root, rel) {
  const file = path.join(root, rel)
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null
}

function checkPortability(root) {
  const errors = []
  const pkg = read(root, 'package.json')
  const min = pkg && /^>=\s*(\d+)/.exec((JSON.parse(pkg).engines || {}).node || '')
  if (!min) {
    errors.push('package.json engines.node must be a ">=N" range')
    return errors
  }
  const minMajor = Number(min[1])

  const compat = read(root, 'spec/COMPATIBILITY.md')
  if (compat === null) errors.push('spec/COMPATIBILITY.md is missing')
  else {
    if (!new RegExp(`\\|\\s*Node\\s*\\|\\s*${minMajor} or newer`).test(compat)) errors.push(`spec/COMPATIBILITY.md platform matrix does not state Node ${minMajor} or newer`)
    if (!/\|\s*Claude Code\s*\|/.test(compat)) errors.push('spec/COMPATIBILITY.md platform matrix has no Claude Code row')
  }

  const ci = read(root, '.github/workflows/ci.yml')
  const matrix = ci && /^\s*node:\s*\[([^\]]*)\]/m.exec(ci)
  if (!matrix) errors.push('ci.yml has no node matrix')
  else {
    const majors = matrix[1].split(',').map((s) => Number(s.trim()))
    if (!majors.includes(minMajor)) errors.push(`ci.yml node matrix does not include the engines minimum ${minMajor}`)
    if (majors.length < 2) errors.push('ci.yml node matrix has fewer than two versions')
  }
  if (ci && !/compat:[\s\S]*?npm run conformance:all/.test(ci)) errors.push('ci.yml compat job does not run conformance:all')

  for (const adapter of ['workflow-tool', 'node-runner', 'common']) {
    if (read(root, `adapters/${adapter}/${adapter === 'common' ? 'bridge.js' : 'index.js'}`) === null) errors.push(`adapters/${adapter} is incomplete`)
  }

  const method = ['spec/SPEC.md', ...['args', 'config', 'gate-status', 'result'].map((n) => `schemas/${n}.schema.json`)]
  for (const rel of method) {
    const text = read(root, rel)
    if (text === null) errors.push(`${rel} is missing`)
    else if (/\b(src|dist)\/|require\(|\.ts\b/.test(text)) errors.push(`${rel} refers to the implementation`)
  }
  return errors
}

function main() {
  const errors = checkPortability(ROOT)
  for (const e of errors) process.stderr.write(`FAIL ${e}\n`)
  if (!errors.length) process.stdout.write('portability-check: ok\n')
  return errors.length ? 1 : 0
}

if (require.main === module) process.exit(main())
module.exports = { checkPortability }
