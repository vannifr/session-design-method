'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { validate, loadSchemas } = require('../../scripts/schema-lite.js')
const { RUNS, replay, serialize, readJson } = require('../../examples/demo-conference-talk/replay.js')

const ROOT = path.join(__dirname, '..', '..')
const DEMO = path.join(ROOT, 'examples', 'demo-conference-talk')
const NOTICE = 'Fictional demo, not real data'
const schemas = loadSchemas(path.join(ROOT, 'schemas'))
const Ajv2020 = require('ajv/dist/2020')
const ajv = new Ajv2020({ strict: true, allowUnionTypes: true, allErrors: true })
for (const s of Object.values(schemas)) ajv.addSchema(s)

function ajvValid(name, value) {
  const v = ajv.getSchema(schemas[name].$id)
  return { ok: v(value) === true, errors: JSON.stringify(v.errors) }
}

function walkFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkFiles(path.join(dir, e.name)) : [path.join(dir, e.name)]))
}

function strings(v, out = []) {
  if (typeof v === 'string') out.push(v)
  else if (Array.isArray(v)) v.forEach((x) => strings(x, out))
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => strings(x, out))
  return out
}

test('demo inputs validate against args.schema.json', () => {
  for (const run of RUNS) {
    const input = readJson(run.input)
    const r = validate(schemas['args.schema.json'], input, schemas)
    assert.ok(r.valid, `${run.input}: ${r.errors.join(' | ')}`)
    const a = ajvValid('args.schema.json', input)
    assert.ok(a.ok, `${run.input} (ajv): ${a.errors}`)
  }
})

test('recorded results validate against result.schema.json', () => {
  for (const run of RUNS) {
    const result = readJson(run.expected)
    const r = validate(schemas['result.schema.json'], result, schemas)
    assert.ok(r.valid, `${run.expected}: ${r.errors.join(' | ')}`)
    const a = ajvValid('result.schema.json', result)
    assert.ok(a.ok, `${run.expected} (ajv): ${a.errors}`)
  }
})

test('replay reproduces the recorded result byte for byte, twice', async () => {
  for (const run of RUNS) {
    const expected = fs.readFileSync(path.join(DEMO, run.expected), 'utf8')
    assert.equal(serialize(await replay(run)), expected, run.name)
    assert.equal(serialize(await replay(run)), expected, `${run.name} second play`)
  }
})

test('the first run fails the why-now gate and the revised run passes it', async () => {
  const first = readJson('expected/result.first.json')
  const revised = readJson('expected/result.revised.json')
  const status = (r, id) => r.gates.find((g) => g.id === id).status
  assert.equal(status(first, 'p3-why-now'), 'fail')
  assert.equal(first.revisionRounds, 1)
  assert.equal(first.unresolvedFindings.length, 1)
  assert.equal(status(revised, 'p3-why-now'), 'pass')
  assert.equal(revised.unresolvedFindings.length, 0)
  assert.ok(first.runReport.calls < 60 && revised.runReport.calls < 60)
})

test('every recording is marked synthetic and names no model', () => {
  for (const run of RUNS) {
    const rec = readJson(run.recording)
    assert.equal(rec.synthetic, true)
    assert.match(rec.model, /^none/)
  }
})

test('every file in the example carries the fictional-demo notice', () => {
  const files = walkFiles(DEMO)
  assert.ok(files.length >= 8)
  for (const f of files) assert.ok(fs.readFileSync(f, 'utf8').includes(NOTICE), `${path.relative(ROOT, f)} lacks the notice`)
})

test('every figure in inputs and recorded answers is marked [ILLUSTRATIVE]', () => {
  for (const run of RUNS) {
    const texts = [...strings(readJson(run.input)), ...strings(readJson(run.recording).calls.map((c) => c.answer))]
    for (const t of texts) if (/\d/.test(t) && !/^P\d+$/.test(t)) assert.ok(t.includes('[ILLUSTRATIVE]'), `unmarked figure in: ${t}`)
  }
})

test('replay fails loudly on a missing, reordered or unused recorded answer', async () => {
  const run = RUNS[1]
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-demo-'))
  try {
    const rec = readJson(run.recording)
    const write = (calls) => {
      const rel = path.relative(DEMO, path.join(tmp, 'rec.json'))
      fs.writeFileSync(path.join(tmp, 'rec.json'), JSON.stringify({ ...rec, calls }))
      return { ...run, recording: rel }
    }
    await assert.rejects(replay(write(rec.calls.slice(0, -2))))
    await assert.rejects(replay(write([...rec.calls, rec.calls[0]])), /not used/)
    const swapped = rec.calls.map((c) => ({ ...c }))
    swapped[2].phase = 'P4'
    await assert.rejects(replay(write(swapped)))
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

function gate(target, termsFile) {
  return spawnSync('python3', ['-I', path.join(ROOT, 'scripts', 'leakgate.py'), target], {
    encoding: 'utf8',
    env: { ...process.env, LEAKGATE_TERMS: termsFile },
  })
}

test('leakgate over the example is clean and fails on a planted term', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-demo-leak-'))
  try {
    const terms = path.join(tmp, 'terms.txt')
    fs.writeFileSync(terms, '# class: planted\nzqxplantedterm\n')
    assert.equal(gate(DEMO, terms).status, 0)
    const copy = path.join(tmp, 'copy')
    fs.cpSync(DEMO, copy, { recursive: true })
    fs.writeFileSync(path.join(copy, 'planted.md'), 'zqxplantedterm\n')
    const r = gate(copy, terms)
    assert.equal(r.status, 1)
    assert.ok(!(r.stdout + r.stderr).includes('zqxplantedterm'))
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
