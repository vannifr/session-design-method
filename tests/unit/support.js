'use strict'
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..', '..')
const lib = require(path.join(root, 'dist', 'lib.cjs'))

function block(i, extra) {
  return { id: `b${i}`, name: `Block ${i}`, line: `line ${i}`, interaction: `talk ${i}`, durationRange: [5, 10], ...extra }
}

function baseIncrement(extra) {
  return {
    depth: 'dirt',
    blocks: [block(1), block(2), block(3), block(4)],
    dod: { wholeRoute: true, timingWithinSlot: true },
    cutProposals: [],
    assumptions: [],
    humanGate: {},
    refused: [],
    guard: { checks: [{ id: 'no-agenda-slide', status: 'pass' }] },
    ...extra,
  }
}

function baseContext(extra) {
  return { engagement: 'cfp', pendingYou: [], guardEnabled: true, artifacts: {}, ...extra }
}

function snapshot(name, produce) {
  const file = path.join(root, 'golden', 'fixtures', 'unit', `${name}.json`)
  const actual = `${JSON.stringify(produce(), null, 1)}\n`
  if (process.env.UPDATE_SNAPSHOTS === '1') {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, actual)
  }
  return { actual, expected: fs.readFileSync(file, 'utf8') }
}

module.exports = { lib, block, baseIncrement, baseContext, snapshot }
