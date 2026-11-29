'use strict'

const assert = require('node:assert/strict')
const { run, check, assertValid, must, DEFAULT, BASE, FULL } = require('./helpers.js')

const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]])) : x))

must('SDM-027', 'brand rules come from config only and invalid config fails naming the path', async () => {
  const without = await run(BASE)
  assert.ok(without.calls.every((c) => c.rules === undefined))
  const rules = [{ id: 'R1', rule: 'no jargon' }]
  const withRules = await run(BASE, { config: { brandRules: rules } })
  const gen = withRules.calls.filter((c) => c.kind === 'generate')
  assert.ok(gen.length > 0)
  assert.ok(gen.every((c) => JSON.stringify(c.rules) === JSON.stringify(rules)))
  await assert.rejects(run(BASE, { config: { brandRules: [{ id: 'R1' }] } }), /brandRules/)
  assert.ok(!check('config.schema.json', { brandRules: 5 }).valid)
})

must('SDM-028', 'language and the evidence id pattern are overridable through config', async () => {
  const lang = await run(BASE, { config: { language: 'fr' } })
  assert.ok(lang.calls.every((c) => c.language === 'fr'))
  const arg = await run({ ...BASE, language: 'nl' }, { config: { language: 'fr' } })
  assert.ok(arg.calls.every((c) => c.language === 'nl'))
  const prov = (c) => (c.phase === 'P6' && c.kind === 'generate' ? { claim: 'one claim', provenance: [{ claim: 'x', sourceId: 'REF-7' }] } : DEFAULT)
  const strict = await run({ ...BASE, evidenceText: 'REF-7' }, { script: prov })
  assert.equal(strict.result.gates.find((g) => g.id === 'evidence').status, 'fail')
  const custom = await run({ ...BASE, evidenceText: 'REF-7' }, { script: prov, config: { evidence: { idPattern: '^REF-[0-9]+$' } } })
  assert.equal(custom.result.gates.find((g) => g.id === 'evidence').status, 'pass')
})

must('SDM-030', 'the run report is complete, the run id is derived from args and configured values never surface', async () => {
  const a = await run(FULL)
  const r = a.result.runReport
  assert.match(r.runId, /^[0-9a-f]{16}$/)
  assert.equal(r.calls, a.calls.length)
  for (const k of ['tokens', 'cost', 'durationMs']) assert.ok(r[k] === null || typeof r[k] === 'number', k)
  const same = await run({ ...FULL })
  assert.equal(same.result.runReport.runId, r.runId)
  const reordered = await run(Object.fromEntries(Object.entries(FULL).reverse()))
  assert.equal(reordered.result.runReport.runId, r.runId)
  const other = await run({ ...FULL, language: 'nl' })
  assert.notEqual(other.result.runReport.runId, r.runId)
  const hidden = ['hid', 'den', 'value', '4711'].join('-')
  const s = await run(FULL, { secrets: { key: hidden }, script: (c) => (c.phase === 'P4' ? { note: 'ok' } : DEFAULT) })
  assert.ok(!JSON.stringify(s.result).includes(hidden))
})

must('SDM-031', 'replay with identical args and answers is byte identical', async () => {
  const script = (c) => (c.phase === 'P7' ? { blocks: [{ text: 'b' }] } : DEFAULT)
  const a = await run(FULL, { replay: true, script })
  const b = await run(FULL, { replay: true, script })
  assert.equal(a.result.runReport.durationMs, null)
  assert.equal(canon(a.result), canon(b.result))
})

must('SDM-033', 'postDeliveryReport makes exactly one retro call and ignores a malformed priorRun with a warning', async () => {
  const { result, calls } = await run({ postDeliveryReport: 'report', priorRun: { claim: 'c' } })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].kind, 'retro')
  assert.ok(!result.warnings.some((w) => w.code === 'PRIORRUN_MALFORMED'))
  assertValid(assert, 'result.schema.json', result)
  const bad = await run({ postDeliveryReport: 'report', priorRun: 'oops' })
  assert.ok(bad.result.warnings.some((w) => w.code === 'PRIORRUN_MALFORMED'))
  assert.equal(bad.calls.length, 1)
})
