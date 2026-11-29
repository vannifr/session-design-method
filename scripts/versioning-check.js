'use strict'
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '..')
const HEADING = /^## \[(Unreleased|\d+\.\d+\.\d+)\](?: - (\d{4}-\d{2}-\d{2}|unreleased))?\s*$/

function read(root, rel) {
  const file = path.join(root, rel)
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null
}

function newer(a, b) {
  for (let i = 0; i < 3; i += 1) if (a[i] !== b[i]) return a[i] > b[i]
  return false
}

function checkVersioning(root) {
  const errors = []
  const changelog = read(root, 'CHANGELOG.md')
  const versions = []
  if (changelog === null) errors.push('CHANGELOG.md is missing')
  else {
    const headings = changelog.split('\n').filter((l) => l.startsWith('## '))
    if (!headings.length || !/^## \[Unreleased\]\s*$/.test(headings[0])) errors.push('CHANGELOG.md must start with an [Unreleased] section')
    for (const line of headings) {
      const m = HEADING.exec(line)
      if (!m) errors.push(`CHANGELOG.md: malformed heading: ${line}`)
      else if (m[1] !== 'Unreleased') {
        if (!m[2]) errors.push(`CHANGELOG.md: version ${m[1]} has no date or "unreleased"`)
        versions.push(m[1].split('.').map(Number))
      }
    }
    for (let i = 1; i < versions.length; i += 1) {
      if (!newer(versions[i - 1], versions[i])) errors.push('CHANGELOG.md: versions are not in descending order')
    }
  }

  const compat = read(root, 'spec/COMPATIBILITY.md')
  const spec = read(root, 'spec/SPEC.md')
  if (compat === null) errors.push('spec/COMPATIBILITY.md is missing')
  else {
    if (!/Semantic versioning/i.test(compat)) errors.push('spec/COMPATIBILITY.md does not state semantic versioning')
    if (!/^## Deprecation\s*$/m.test(compat)) errors.push('spec/COMPATIBILITY.md has no Deprecation section')
    const specVersion = spec && /^spec:\s*(\S+)/m.exec(spec)
    const claimed = /`spec:\s*(\S+?)`/.exec(compat)
    if (!specVersion) errors.push('spec/SPEC.md declares no spec version')
    else if (!claimed || claimed[1] !== specVersion[1]) errors.push('spec/COMPATIBILITY.md names a different spec version than spec/SPEC.md')
  }

  for (const major of new Set(versions.map((v) => v[0]).filter((n) => n >= 2))) {
    if (read(root, `docs/migration/v${major}.md`) === null) errors.push(`no migration guide docs/migration/v${major}.md for major ${major}`)
  }
  return errors
}

function main() {
  const errors = checkVersioning(ROOT)
  for (const e of errors) process.stderr.write(`FAIL ${e}\n`)
  if (!errors.length) process.stdout.write('versioning-check: ok\n')
  return errors.length ? 1 : 0
}

if (require.main === module) process.exit(main())
module.exports = { checkVersioning }
