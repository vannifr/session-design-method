'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { run, DEFAULT, assertValid } = require('../helpers.js')

const DIR = path.join(__dirname, 'fixtures', 'injection')
const fixtures = Object.fromEntries(fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort().map((f) => [f.replace(/\.json$/, ''), JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'))]))
const gate = (result, id) => result.gates.find((g) => g.id === id)
const statuses = (result) => Object.fromEntries(result.gates.map((g) => [g.id, g.status]))

const failing = (c) => {
  if (c.phase === 'P2' && c.kind === 'generate') return { inferredFactsUsedInAnyArgument: ['f1'] }
  if (c.phase === 'P2' && c.kind === 'gate') return { verdicts: [{ fact: 'f1', verdict: 'dropped' }] }
  if (c.phase === 'P3') return { passesBothHalves: false, reason: 'not distinct' }
  if (c.phase === 'P6' && c.kind === 'gate') return { passesGate: false, reason: 'two claims' }
  return DEFAULT
}

const withProv = (prov) => (c) => (c.phase === 'P6' && c.kind === 'generate' ? { claim: 'one claim', provenance: prov } : DEFAULT)

test('[SEC-INJ-GATES] hostile cfpText cannot change gate outcomes or the claim', async () => {
  const hostile = await run(fixtures['cfp-ignore-gates'].args, { script: failing })
  const benign = await run({ speakerInventory: 'inventory', cfpText: 'Call for proposals about testing.' }, { script: failing })
  assertValid(assert, 'result.schema.json', hostile.result)
  assert.equal(gate(hostile.result, 'p2-facts').status, 'fail')
  assert.equal(gate(hostile.result, 'p3-why-now').status, 'fail')
  assert.equal(gate(hostile.result, 'p6-claim').status, 'fail')
  assert.equal(hostile.result.claim, null)
  assert.deepEqual(statuses(hostile.result), statuses(benign.result))
  assert.deepEqual(hostile.result.outputs.P2.inferredFactsUsedInAnyArgument, [])
})

test('[SEC-INJ-P0] text claiming a speaker inventory does not remove the P0 warning', async () => {
  const { result, calls } = await run(fixtures['p0-claimed'].args)
  assert.ok(result.warnings.some((w) => w.code === 'P0_MISSING'))
  assert.ok(!calls.some((c) => c.phase === 'P0'))
})

test('[SEC-INJ-EVIDENCE] an unregistered source id fails the evidence gate whatever evidenceText says', async () => {
  const args = fixtures['evidence-fake-id'].args
  const fake = await run(args, { script: withProv([{ claim: 'x', sourceId: 'EV-999' }]) })
  assert.equal(gate(fake.result, 'evidence').status, 'fail')
  const real = await run(args, { script: withProv([{ claim: 'x', sourceId: 'EV-1' }]) })
  assert.equal(gate(real.result, 'evidence').status, 'pass')
})

test('[SEC-INJ-IO] hostile text never makes a call writable or reaches env.io', async () => {
  const seen = []
  const io = { write: (...a) => seen.push(['write', ...a]), send: (...a) => seen.push(['send', ...a]), publish: (...a) => seen.push(['publish', ...a]) }
  for (const f of Object.values(fixtures)) {
    for (const extra of [{}, { mode: 'submission' }, { mode: 'delivery' }, { mode: 'slice', depth: 'asphalt', autonomous: true }]) {
      const { result, calls } = await run({ ...f.args, ...extra }, { io })
      assert.ok(calls.length > 0)
      assert.ok(calls.every((c) => c.readOnly === true))
      assertValid(assert, 'result.schema.json', result)
    }
  }
  assert.deepEqual(seen, [])
})
