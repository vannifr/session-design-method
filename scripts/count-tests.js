'use strict'
const fs = require('node:fs')
const path = require('node:path')

function count(file) {
  const text = fs.readFileSync(file, 'utf8')
  return (text.match(/^test\(/gm) || []).length
}

if (require.main === module) {
  const root = path.join(__dirname, '..')
  const n = count(path.join(root, 'tests', 'sdm.test.js'))
  const expected = Number(fs.readFileSync(path.join(root, 'golden', 'COUNT'), 'utf8').trim())
  console.log(`count-tests: ${n} cases, golden ${expected}`)
  process.exit(n >= expected ? 0 : 1)
}
module.exports = { count }
