'use strict'

const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const { validate, loadSchemas } = require(path.join(__dirname, '..', '..', 'scripts', 'schema-lite.js'))

const ROOT = path.join(__dirname, '..', '..')
const SCHEMAS = loadSchemas(path.join(ROOT, 'schemas'))
const LEVEL_RANK = { Core: 0, Gates: 1, Full: 2 }
const LOCAL_LABELS = new Set(['Final report', 'P11 dry-run plan', 'Quality checklist'])

function loadLib() {
  return require(path.join(ROOT, 'dist', 'lib.cjs'))
}

function mustLevels() {
  const levels = {}
  const text = fs.readFileSync(path.join(ROOT, 'spec', 'SPEC.md'), 'utf8')
  for (const m of text.matchAll(/\*\*(SDM-\d{3})\*\*\s*\[(Core|Gates|Full)\]/g)) levels[m[1]] = m[2]
  return levels
}

function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`
  return JSON.stringify(v)
}

function validateConfig(config) {
  if (!config) return
  const r = validate(SCHEMAS['config.schema.json'], config, SCHEMAS)
  if (!r.valid) throw new Error(`config${r.errors[0].split(':')[0]} is invalid (${r.errors[0].split(': ').slice(1).join(': ')}); fix the config so it matches schemas/config.schema.json`)
}

function agentTools(file) {
  const m = fs.readFileSync(file, 'utf8').match(/^tools:\s*(.+)$/m)
  return m ? m[1].split(',').map((s) => s.trim()).filter(Boolean) : []
}

function createAdapter({ name, level, implementationVersion, core, toolsFile }) {
  const levels = mustLevels()

  async function run(args, env) {
    args = args || {}
    env = env || {}
    core.validateSpecArgs(args)
    validateConfig(env.config)
    const config = env.config || {}
    const plan = core.planRun(args, config)
    const { language, builtInCap, frozen, isSlice, highway } = plan
    const sim = env.simulateCalls || 0
    const seq = []
    const nulls = []
    let calls = 0
    let abortedReason = null

    async function port(phase, kind, label, prompt) {
      calls++
      const payload = { phase, kind, label, prompt: prompt || label, language, readOnly: true }
      if (kind === 'generate' && config.brandRules) payload.rules = config.brandRules
      const out = await env.agent(payload)
      const value = out === undefined ? null : out
      seq.push({ phase, kind, label, answer: value })
      if (value === null) nulls.push(phase)
      return value
    }

    for (let i = 0; i < core.simulatedCallCount(sim, builtInCap); i++) await port('P4', 'generate', 'simulated call')

    let preClaim = null
    let preCalls = 0
    const claimDraft = args.existingDraft && typeof args.existingDraft.claim === 'string' ? args.existingDraft.claim : ''
    const sliceClaimStep = isSlice && !highway && !args.evidenceMining && !frozen.includes('claim') && !claimDraft && !core.simulationExhaustsCap(sim, builtInCap)
    if (sliceClaimStep) {
      const ctx = `Speaker inventory: ${args.speakerInventory || '[none]'}\nFormat: ${args.format || '[unknown]'}\nConference: ${args.conferenceName || '[unknown]'}`
      abortedReason = core.capAbortReason(calls, args, builtInCap)
      if (!abortedReason) {
        preCalls++
        const gen = await port('P6', 'generate', 'P6 slice claim generation', `State the single claim of this session in one sentence.\n${ctx}`)
        const text = gen && typeof gen.claim === 'string' ? gen.claim : gen && gen.claim && typeof gen.claim === 'object' ? gen.claim.claim || gen.claim.text || '' : ''
        if (text) {
          abortedReason = core.capAbortReason(calls, args, builtInCap)
          if (!abortedReason) {
            preCalls++
            const verdict = await port('P6', 'gate', 'P6 claim gate', `Does this claim pass the single-claim gate (one claim, falsifiable, specific)?\nClaim: ${text}`)
            if (verdict && verdict.passesGate === true) preClaim = text
          }
        }
      }
    }

    let flat = {}
    if (!abortedReason && core.simulationExhaustsCap(sim, builtInCap)) abortedReason = 'AGENT_CALL_CAP_EXCEEDED'
    else if (!abortedReason) {
      const bundleArgs = { ...args, language }
      if (plan.unknownMode) delete bundleArgs.mode
      if (isSlice) bundleArgs.depth = plan.depth
      const draft = core.frozenDraft(args, frozen, preClaim)
      if (Object.keys(draft).length) bundleArgs.existingDraft = draft
      const reserved = core.reserveCalls(args, builtInCap, sim + preCalls)
      if (reserved !== undefined) bundleArgs.maxAgents = reserved

      let batch = null
      const coalesced = (schema, label, prompt) => {
        if (!batch) {
          const mine = { items: [] }
          batch = mine
          mine.done = new Promise((resolve) => setImmediate(resolve)).then(async () => {
            batch = null
            const names = mine.items.map((i) => i.label.replace(/^P10 review: ?/, ''))
            const joined = mine.items.length === 1 ? mine.items[0].prompt : mine.items.map((i, n) => `Reviewer ${n + 1} (${names[n]}):\n${i.prompt}`).join('\n\n---\n\n')
            const out = await port('P10', 'review', mine.items.length === 1 ? mine.items[0].label : 'P10 review: all personas', joined)
            return out === null ? null : core.fill(mine.items[0].schema, out)
          })
        }
        const idx = batch.items.push({ schema, label, prompt }) - 1
        return batch.done.then((filled) => {
          if (filled === null) return null
          if (idx === 0) {
            seq[seq.length - 1].filled = filled
            return filled
          }
          return core.fill(schema, { findings: [] })
        })
      }
      const bundleAgent = async (prompt, opts) => {
        const label = (opts && opts.label) || ''
        const schema = opts && opts.schema
        if (LOCAL_LABELS.has(label)) return core.fill(schema, {})
        const [phase, kind] = core.classify(label)
        if (phase === 'P10' && kind === 'review' && /^P10 review/.test(label)) return coalesced(schema, label, prompt)
        const out = await port(phase, kind, label, prompt)
        if (out === null) return null
        const filled = core.fill(schema, out)
        seq[seq.length - 1].filled = filled
        return filled
      }
      flat = (await core.execute({ args: bundleArgs, agent: bundleAgent, log: () => {}, phase: () => {}, budget: env.budget })) || {}
      if (flat.abortedReason) abortedReason = flat.abortedReason
      abortedReason = core.settleAbortReason(abortedReason, args, sim, builtInCap)
    }

    return core.buildSpecResult({
      args,
      plan,
      flat,
      seq,
      calls,
      nulls,
      preClaim,
      abortedReason,
      budget: env.budget,
      implementationVersion,
      runId: crypto.createHash('sha256').update(canonical(args)).digest('hex').slice(0, 16),
    })
  }

  const adapter = {
    name,
    level,
    implementationVersion,
    limits: core.SPEC_LIMITS,
    supports: (id) => levels[id] !== undefined && LEVEL_RANK[levels[id]] <= LEVEL_RANK[level],
    run,
  }
  if (toolsFile) adapter.toolSet = agentTools(toolsFile)
  return adapter
}

module.exports = { createAdapter, loadLib, agentTools }
