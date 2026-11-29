'use strict'

const fs = require('node:fs')
const path = require('node:path')

function excerpt(text, version) {
  const lines = text.split('\n')
  const head = new RegExp(`^## \\[?v?${version.replace(/\./g, '\\.')}\\]?(\\s|$)`)
  const start = lines.findIndex((l) => head.test(l))
  if (start < 0) return null
  let end = lines.findIndex((l, i) => i > start && /^## /.test(l))
  if (end < 0) end = lines.length
  return `${lines.slice(start + 1, end).join('\n').trim()}\n`
}

function main(argv) {
  const version = argv[0]
  if (!version) {
    console.error('usage: changelog-excerpt.js <version>')
    return 2
  }
  const file = path.join(__dirname, '..', 'CHANGELOG.md')
  if (!fs.existsSync(file)) {
    console.error('changelog-excerpt: CHANGELOG.md missing')
    return 1
  }
  const out = excerpt(fs.readFileSync(file, 'utf8'), version)
  if (out === null || out.trim() === '') {
    console.error(`changelog-excerpt: no entry for ${version}`)
    return 1
  }
  process.stdout.write(out)
  return 0
}

if (require.main === module) process.exit(main(process.argv.slice(2)))

module.exports = { excerpt }
