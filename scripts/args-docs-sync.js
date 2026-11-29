'use strict'
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '..')

function missingArgs(schema, doc) {
  return Object.keys(schema.properties || {}).filter((name) => !doc.includes('`' + name + '`'))
}

function main() {
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas', 'args.schema.json'), 'utf8'))
  const doc = fs.readFileSync(path.join(ROOT, 'docs', 'reference', 'cli-and-args.md'), 'utf8')
  const missing = missingArgs(schema, doc)
  if (missing.length) {
    console.error('args-docs-sync failed: docs/reference/cli-and-args.md does not name: ' + missing.join(', '))
    process.exit(1)
  }
  console.log('args-docs-sync ok: every args property is documented')
}

if (require.main === module) main()
module.exports = { missingArgs }
