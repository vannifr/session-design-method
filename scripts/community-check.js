'use strict'
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '..')

function read(root, rel) {
  const file = path.join(root, rel)
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null
}

function checkCommunity(root) {
  const errors = []
  const dir = path.join(root, '.github', 'ISSUE_TEMPLATE')
  const templates = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.md')) : []
  if (!templates.length) errors.push('.github/ISSUE_TEMPLATE has no issue template')
  for (const name of templates) {
    const text = fs.readFileSync(path.join(dir, name), 'utf8')
    const front = /^---\n([\s\S]*?)\n---\n/.exec(text)
    if (!front) errors.push(`${name}: no front matter`)
    else for (const key of ['name', 'about']) if (!new RegExp(`^${key}:\\s*\\S`, 'm').test(front[1])) errors.push(`${name}: front matter has no ${key}`)
    if (!/^## \S/m.test(text)) errors.push(`${name}: no sections to fill in`)
  }
  const config = read(root, '.github/ISSUE_TEMPLATE/config.yml')
  if (config === null) errors.push('.github/ISSUE_TEMPLATE/config.yml is missing')
  else {
    if (!/^blank_issues_enabled:\s*false\s*$/m.test(config)) errors.push('config.yml allows blank issues')
    if (!/security\/advisories/.test(config)) errors.push('config.yml has no link to private vulnerability reporting')
  }
  const conduct = read(root, 'CODE_OF_CONDUCT.md')
  if (conduct === null) errors.push('CODE_OF_CONDUCT.md is missing')
  else if (!/^## Enforcement\s*$/m.test(conduct)) errors.push('CODE_OF_CONDUCT.md has no Enforcement section')
  const contributing = read(root, 'CONTRIBUTING.md')
  if (contributing === null) errors.push('CONTRIBUTING.md is missing')
  else if (!/CODE_OF_CONDUCT\.md/.test(contributing)) errors.push('CONTRIBUTING.md does not point to the code of conduct')
  const security = read(root, 'SECURITY.md')
  if (security === null) errors.push('SECURITY.md is missing')
  else if (!/private vulnerability reporting/i.test(security)) errors.push('SECURITY.md has no private reporting channel')
  return errors
}

function main() {
  const errors = checkCommunity(ROOT)
  for (const e of errors) process.stderr.write(`FAIL ${e}\n`)
  if (!errors.length) process.stdout.write('community-check: ok\n')
  return errors.length ? 1 : 0
}

if (require.main === module) process.exit(main())
module.exports = { checkCommunity }
