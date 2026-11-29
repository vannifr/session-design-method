'use strict'
const NOTICE = 'Fictional demo, not real data'
const fs = require('node:fs')
const path = require('node:path')
const { createNodeRunner } = require('../../adapters/node-runner')

const DIR = __dirname
const RUNS = [
  { name: 'first', input: 'input.first.json', recording: 'recording.first.json', expected: 'expected/result.first.json' },
  { name: 'revised', input: 'input.revised.json', recording: 'recording.revised.json', expected: 'expected/result.revised.json' },
]

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(DIR, rel), 'utf8'))
}

function serialize(result) {
  return `${JSON.stringify(result, null, 2)}\n`
}

function recordedAgent(recording) {
  const queues = new Map()
  for (const c of recording.calls) {
    if (!queues.has(c.label)) queues.set(c.label, [])
    queues.get(c.label).push(c)
  }
  const agent = async (call) => {
    const queue = queues.get(call.label)
    if (!queue || queue.length === 0) throw new Error(`recording has no answer left for '${call.label}'`)
    const next = queue.shift()
    if (next.phase !== call.phase || next.kind !== call.kind) throw new Error(`recording expects ${next.phase}/${next.kind} for '${call.label}', run asked ${call.phase}/${call.kind}`)
    return JSON.parse(JSON.stringify(next.answer))
  }
  const leftover = () => [...queues.values()].reduce((n, q) => n + q.length, 0)
  return { agent, leftover }
}

async function replay(run) {
  const recording = readJson(run.recording)
  const input = readJson(run.input)
  const { agent, leftover } = recordedAgent(recording)
  const result = await createNodeRunner(agent).run(input)
  if (leftover() !== 0) throw new Error(`${leftover()} recorded answer(s) were not used by the run`)
  return result
}

function gateTable(result) {
  return result.gates.map((g) => `${g.id}: ${g.status}`).join(', ')
}

async function main(argv) {
  const write = argv.includes('--write')
  let bad = 0
  const results = {}
  for (const run of RUNS) {
    const result = await replay(run)
    results[run.name] = result
    const text = serialize(result)
    const file = path.join(DIR, run.expected)
    if (write) {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, text)
    } else if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) {
      bad++
      process.stderr.write(`${run.name}: replay differs from ${run.expected}\n`)
    }
    process.stdout.write(`${run.name}: calls=${result.runReport.calls} revisionRounds=${result.revisionRounds} claim=${result.claim === null ? 'null' : 'set'} gates=[${gateTable(result)}]\n`)
  }
  process.stdout.write(`${NOTICE}; replay of recorded answers, no model was called\n`)
  return bad === 0 ? 0 : 1
}

if (require.main === module) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code }, (err) => { process.stderr.write(`${err.message}\n`); process.exitCode = 1 })
}

module.exports = { RUNS, replay, serialize, readJson, recordedAgent }
