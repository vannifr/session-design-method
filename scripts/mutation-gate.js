'use strict'
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const reportPath = process.env.MUTATION_REPORT || path.join(root, 'reports', 'mutation', 'mutation.json')
const threshold = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'mutation-threshold.json'), 'utf8')).break

function score(report) {
  let killed = 0
  let total = 0
  for (const file of Object.values(report.files)) {
    for (const m of file.mutants) {
      if (m.status === 'Ignored' || m.status === 'CompileError' || m.status === 'RuntimeError') continue
      total += 1
      if (m.status === 'Killed' || m.status === 'Timeout') killed += 1
    }
  }
  return total === 0 ? 0 : (killed / total) * 100
}

function main() {
  if (!fs.existsSync(reportPath)) {
    console.error(`mutation-gate: no report at ${reportPath}; run npm run mutation`)
    return 1
  }
  const value = score(JSON.parse(fs.readFileSync(reportPath, 'utf8')))
  console.log(`mutation-gate: score ${value.toFixed(2)} threshold ${threshold}`)
  return value >= threshold ? 0 : 1
}

if (require.main === module) process.exit(main())
module.exports = { score }
