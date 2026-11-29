'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const { validate, loadSchemas } = require(path.join(__dirname, '..', 'scripts', 'schema-lite.js'))
const { load } = require('./adapter.js')

const adapter = load()
const schemas = loadSchemas(path.join(__dirname, '..', 'schemas'))
const DEFAULT = Symbol('default')
const ROOT = __dirname

const DEFAULTS = {
  'P1:generate': {},
  'P2:generate': { inferredFactsUsedInAnyArgument: [] },
  'P3:generate': { passesBothHalves: true },
  'P4:generate': {},
  'P5:generate': {},
  'P6:generate': { claim: 'one claim' },
  'P6:gate': { passesGate: true },
  'P7:generate': { blocks: [] },
  'P8:generate': {},
  'P8q:generate': {},
  'P9:generate': {},
  'P9:review': {},
  'P10:review': { findings: [] },
  'P10:retro': { lessons: [] },
}

function scripted(fn) {
  const calls = []
  const agent = async (call) => {
    calls.push(call)
    const r = fn ? await fn(call, calls.length) : DEFAULT
    if (r !== DEFAULT) return r
    const d = DEFAULTS[`${call.phase}:${call.kind}`]
    return d === undefined ? {} : JSON.parse(JSON.stringify(d))
  }
  return { agent, calls }
}

async function run(args, opts = {}) {
  const s = scripted(opts.script)
  const env = { agent: s.agent }
  for (const k of ['budget', 'config', 'replay', 'secrets', 'simulateCalls', 'io']) if (opts[k] !== undefined) env[k] = opts[k]
  const result = await adapter.run(args, env)
  return { result, calls: s.calls }
}

function check(schemaName, value) {
  return validate(schemas[schemaName], value, schemas)
}

function assertValid(assert, schemaName, value) {
  const r = check(schemaName, value)
  assert.ok(r.valid, `${schemaName}: ${r.errors.join(' | ')}`)
  const a = checkAjv(schemaName, value)
  assert.ok(a.valid, `${schemaName} (ajv): ${a.errors.join(' | ')}`)
}

const LEVEL_RANK = { Core: 0, Gates: 1, Full: 2 }

const MUST_LEVELS = (() => {
  const map = {}
  const spec = fs.readFileSync(path.join(__dirname, '..', 'spec', 'SPEC.md'), 'utf8')
  for (const line of spec.split('\n')) {
    const m = line.match(/^- \*\*(SDM-\d{3})\*\* \[(Core|Gates|Full)\]/)
    if (m) map[m[1]] = m[2]
  }
  return map
})()

function must(id, name, fn, opts = {}) {
  const title = `[${id}] ${name}`
  const level = MUST_LEVELS[id]
  if (level === undefined) return test(title, () => assert.fail(`${id} is not defined in spec/SPEC.md`))
  if (LEVEL_RANK[level] > LEVEL_RANK[adapter.level]) return test(title, { todo: `${id} is a ${level} requirement; adapter ${adapter.name} claims ${adapter.level}` }, () => {})
  if (!adapter.supports(id)) return test(title, () => assert.fail(`adapter ${adapter.name} claims ${adapter.level} but does not support ${id}; support it or lower the claimed level`))
  if (opts.todo) return test(title, { todo: opts.todo }, fn)
  return test(title, fn)
}

function fixture(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'fixtures', rel), 'utf8'))
}

function fixtureNames(dir) {
  return fs.readdirSync(path.join(ROOT, 'fixtures', dir)).filter((f) => f.endsWith('.json')).sort()
}

const FULL = {
  speakerInventory: 'inventory',
  priorProgrammeText: 'prior',
  cfpText: 'cfp',
  minutePlanDraftText: 'plan',
  deckOutlineText: 'deck',
}
const BASE = { speakerInventory: 'inventory' }

const Ajv2020 = require('ajv/dist/2020')
const ajv = new Ajv2020({ strict: true, allowUnionTypes: true, allErrors: true })
for (const sch of Object.values(schemas)) ajv.addSchema(sch)

function checkAjv(schemaName, value) {
  const v = ajv.getSchema(schemas[schemaName].$id)
  return { valid: v(value) === true, errors: (v.errors || []).map((e) => `${e.instancePath || '/'} ${e.message}`) }
}

module.exports = { checkAjv, ajv, adapter, schemas, DEFAULT, run, check, assertValid, must, fixture, fixtureNames, FULL, BASE, scripted }
