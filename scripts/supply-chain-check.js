'use strict'
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '..')
const CI_STEPS = [
  ['npm ci', 'installs from the lockfile'],
  ['npm audit', 'runs the dependency audit'],
  ['scripts/sbom.js', 'writes the SBOM'],
  ['gitleaks', 'runs the history scan'],
]

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function checkSupplyChain(root) {
  const errors = []
  const lockFile = path.join(root, 'package-lock.json')
  if (!fs.existsSync(lockFile)) {
    errors.push('package-lock.json is missing')
  } else {
    const lock = readJson(lockFile)
    for (const [name, entry] of Object.entries(lock.packages || {})) {
      if (!name || entry.link) continue
      const resolved = entry.resolved || ''
      if (/^git\+ssh:/.test(resolved)) errors.push(`${name}: resolved over git+ssh`)
      if (/^git\+/.test(resolved) && !/#[0-9a-f]{40}$/.test(resolved)) errors.push(`${name}: git dependency not pinned to a commit`)
      if (!entry.integrity && !/^git\+/.test(resolved)) errors.push(`${name}: no integrity hash`)
    }
  }
  const pkgFile = path.join(root, 'package.json')
  if (!fs.existsSync(pkgFile)) {
    errors.push('package.json is missing')
  } else {
    const pkg = readJson(pkgFile)
    for (const [name, range] of Object.entries(pkg.devDependencies || {})) {
      if (/^[\^~><*]|latest/.test(range)) errors.push(`devDependency ${name} is not pinned exactly: ${range}`)
    }
    for (const [name, range] of Object.entries(pkg.dependencies || {})) {
      if (/^\*|latest|^$/.test(range)) errors.push(`dependency ${name} is unbounded: ${range}`)
    }
  }
  const ciFile = path.join(root, '.github', 'workflows', 'ci.yml')
  const ci = fs.existsSync(ciFile) ? fs.readFileSync(ciFile, 'utf8') : ''
  for (const [needle, what] of CI_STEPS) {
    if (!ci.includes(needle)) errors.push(`.github/workflows/ci.yml no longer ${what}`)
  }
  return errors
}

function main() {
  const errors = checkSupplyChain(ROOT)
  for (const e of errors) process.stderr.write(`FAIL ${e}\n`)
  if (!errors.length) process.stdout.write('supply-chain-check: ok\n')
  return errors.length ? 1 : 0
}

if (require.main === module) process.exit(main())
module.exports = { checkSupplyChain }
