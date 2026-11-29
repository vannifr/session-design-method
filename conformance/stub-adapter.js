'use strict'

const crypto = require('node:crypto')
const path = require('node:path')
const { validate, loadSchemas } = require(path.join(__dirname, '..', 'scripts', 'schema-lite.js'))

const SCHEMAS = loadSchemas(path.join(__dirname, '..', 'schemas'))
const ALL_PHASES = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P8q', 'P9', 'P10']
const ROUTE_ORDER = ['P1', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P8q', 'P9']
const DEPTHS = ['dirt', 'cobblestone', 'asphalt', 'highway']
const LIMITS = { agentCallCap: 60, sliceCaps: { dirt: 6, cobblestone: 12, asphalt: 22 } }
const WINDOW = 5
const TRIP = 3
const BUDGET_THRESHOLD = 0.8
const DEFAULT_ID_PATTERN = '^EV-[0-9]+$'
const MARKER = '[EVIDENCE NEEDED'

class Abort extends Error {
  constructor(reason) {
    super(reason)
    this.reason = reason
  }
}

function fail(field, cause, action) {
  return new Error(`${field} ${cause}; ${action}`)
}

function canonical(v) {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`
  return JSON.stringify(v)
}

function normalizePhase(p) {
  return p === 'P8¾' ? 'P8q' : p
}

function validateInput(args, env) {
  if (args.maxAgents !== undefined && !(Number.isInteger(args.maxAgents) && args.maxAgents > 0)) {
    throw fail('args.maxAgents', `must be a positive integer, got ${JSON.stringify(args.maxAgents)}`, 'supply a whole number of 1 or more')
  }
  if (args.evidenceMining && args.mode !== 'slice') {
    throw fail('args.evidenceMining', "is only allowed in mode 'slice'", "set args.mode to 'slice' or remove args.evidenceMining")
  }
  if (env.config) {
    const r = validate(SCHEMAS['config.schema.json'], env.config, SCHEMAS)
    if (!r.valid) throw fail(`config${r.errors[0].split(':')[0]}`, `is invalid (${r.errors[0].split(': ').slice(1).join(': ')})`, 'fix the config so it matches schemas/config.schema.json')
  }
}

async function run(args, env) {
  args = args || {}
  env = env || {}
  validateInput(args, env)
  const config = env.config || {}
  const language = args.language || config.language || 'en'
  const idPattern = (config.evidence && config.evidence.idPattern) || DEFAULT_ID_PATTERN
  const warnings = []
  const decisions = []
  const degradations = []
  const gates = []
  const outputs = {}
  const unknownMode = args.mode && !['submission', 'delivery', 'slice'].includes(args.mode)
  const mode = unknownMode ? null : args.mode || null
  const isSlice = mode === 'slice'
  let depth = args.depth || 'dirt'
  if (isSlice && !DEPTHS.includes(depth)) {
    warnings.push({ code: 'DEPTH_UNKNOWN', message: `unknown depth '${depth}'; using 'dirt'` })
    depth = 'dirt'
  }
  const highway = isSlice && depth === 'highway'
  const delivery = mode === 'delivery' || highway
  const frozen = new Set(args.frozenArtifacts || [])
  const builtInCap = isSlice && !highway ? LIMITS.sliceCaps[depth] : LIMITS.agentCallCap
  const tightens = args.maxAgents !== undefined && args.maxAgents < builtInCap
  if (args.postDeliveryReport === undefined && !args.speakerInventory) warnings.push({ code: 'P0_MISSING', message: 'no speakerInventory; P0 is a human answer, treat P0-dependent gates as unresolved' })
  if (unknownMode) warnings.push({ code: 'MODE_UNKNOWN', message: `unknown mode '${args.mode}'; default behaviour applies` })

  let planned
  if (args.postDeliveryReport) planned = []
  else if (isSlice && !highway) planned = ['P4', 'P6', 'P7', ...(args.guard === false ? [] : ['P10'])]
  else if (mode === 'submission') planned = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P9', 'P10']
  else planned = ALL_PHASES.slice()
  const status = {}
  for (const id of planned) status[id] = { id, status: 'not-reached', calls: 0 }

  let calls = 0
  let current = null
  let abortedReason = null
  let circuitOpen = false
  const recent = []

  function degrade(phase, message) {
    degradations.push({ mustId: 'SDM-021', phase, message })
    if (status[phase] && status[phase].status !== 'aborted') status[phase].status = 'degraded'
  }

  async function call(phase, kind, label) {
    calls++
    if (status[phase]) status[phase].calls++
    if (tightens && calls > args.maxAgents) throw new Abort('MAX_AGENTS_EXCEEDED')
    if (calls > builtInCap) throw new Abort('AGENT_CALL_CAP_EXCEEDED')
    if (circuitOpen) return null
    const payload = { phase, kind, label, prompt: `${label} for ${args.format || 'talk'}`, language, readOnly: true }
    if (kind === 'generate' && config.brandRules) payload.rules = config.brandRules
    const out = await env.agent(payload)
    const value = out === undefined ? null : out
    recent.push(value === null)
    if (recent.length > WINDOW) recent.shift()
    if (value === null) degrade(phase, `${label} returned no answer`)
    if (recent.length === WINDOW && recent.filter(Boolean).length >= TRIP) {
      circuitOpen = true
      throw new Abort('CIRCUIT_BREAKER_OPEN')
    }
    return value
  }

  function setRan(id) {
    if (status[id] && status[id].status === 'not-reached') status[id].status = 'ran'
  }

  function skip(id, reason) {
    if (!status[id]) return
    status[id] = { id, status: 'skipped', calls: status[id].calls, reason }
    decisions.push({ phase: id, decision: 'skipped', reason })
  }

  function gate(id, phase, st, reason) {
    const entry = { id, phase, status: st, reason }
    const i = gates.findIndex((g) => g.id === id)
    if (i >= 0) gates[i] = entry
    else gates.push(entry)
  }

  let claim = null

  const steps = {
    async P1() {
      if (!args.priorProgrammeText) return skip('P1', 'no priorProgrammeText supplied')
      outputs.P1 = await call('P1', 'generate', 'P1 forensics')
    },
    async P2() {
      if (!args.cfpText) return skip('P2', 'no cfpText supplied')
      const out = await call('P2', 'generate', 'P2 CfP mining')
      if (out === null) return
      const used = out.inferredFactsUsedInAnyArgument || []
      if (!used.length) {
        outputs.P2 = out
        return gate('p2-facts', 'P2', 'pass', 'no inferred fact is used in an argument')
      }
      const verdicts = await call('P2', 'gate', 'P2 fact gate')
      if (verdicts === null) {
        outputs.P2 = out
        return gate('p2-facts', 'P2', 'open', 'fact gate gave no answer')
      }
      const dropped = new Set((verdicts.verdicts || []).filter((v) => v.verdict === 'dropped').map((v) => v.fact))
      for (const f of dropped) decisions.push({ phase: 'P2', decision: 'dropped fact', reason: f })
      outputs.P2 = { ...out, inferredFactsUsedInAnyArgument: used.filter((f) => !dropped.has(f)) }
      gate('p2-facts', 'P2', dropped.size ? 'fail' : 'pass', dropped.size ? `${dropped.size} inferred fact(s) dropped` : 'all inferred facts confirmed')
    },
    async P3() {
      const out = await call('P3', 'generate', 'P3 why-now')
      if (out === null) return
      outputs.P3 = out
      if (typeof out.passesBothHalves !== 'boolean') return gate('p3-why-now', 'P3', 'open', 'no verdict in the P3 answer')
      gate('p3-why-now', 'P3', out.passesBothHalves ? 'pass' : 'fail', out.reason || (out.passesBothHalves ? 'passes both halves' : 'fails at least one half'))
    },
    async P4() {
      outputs.P4 = await call('P4', 'generate', 'P4 personas')
    },
    async P5() {
      outputs.P5 = await call('P5', 'generate', 'P5 pre-mortem')
    },
    async P6() {
      if (frozen.has('claim')) {
        claim = (args.existingDraft && args.existingDraft.claim) || null
        return skip('P6', 'claim is frozen; the existing draft claim is kept')
      }
      const out = await call('P6', 'generate', 'P6 claim')
      if (out === null) return
      outputs.P6 = out
      const verdict = await call('P6', 'gate', 'P6 claim gate')
      if (verdict === null) {
        claim = null
        return gate('p6-claim', 'P6', 'open', 'claim gate gave no answer')
      }
      claim = verdict.passesGate === true ? out.claim : null
      gate('p6-claim', 'P6', verdict.passesGate === true ? 'pass' : 'fail', verdict.reason || 'no reason given')
    },
    async P7() {
      outputs.P7 = await call('P7', 'generate', 'P7 load-bearing')
    },
    async P8() {
      outputs.P8 = await call('P8', 'generate', 'P8 structure and timing')
    },
    async P8q() {
      outputs.P8q = await call('P8q', 'generate', 'P8 deck craft')
    },
    async P9() {
      const audit = frozen.has('title') || frozen.has('abstract')
      outputs.P9 = await call('P9', audit ? 'review' : 'generate', audit ? 'P9 audit' : 'P9 title and abstract')
    },
    async P10() {
      outputs.P10 = await call('P10', 'review', 'P10 persona review')
    },
  }

  function plan(id, force) {
    if (!status[id]) return 'omit'
    if (delivery && !force && ['P1', 'P2', 'P3'].includes(id)) return 'positioning settled at submission'
    if (!delivery && !mode && id === 'P8' && !args.minutePlanDraftText) return 'no minutePlanDraftText supplied'
    if (!delivery && !mode && id === 'P8q' && !args.deckOutlineText) return 'no deckOutlineText supplied'
    if (mode === 'submission' && ['P7', 'P8', 'P8q'].includes(id)) return 'omit'
    return null
  }

  async function step(id, force) {
    const why = plan(id, force)
    if (why === 'omit') return
    if (why) return skip(id, why)
    current = id
    await steps[id]()
    setRan(id)
    current = null
  }

  function actionable() {
    const findings = (outputs.P10 && outputs.P10.findings) || []
    return findings
      .filter((f) => f.severity !== 'low' && !['none', 'P11'].includes(f.routesToPhase))
      .map((f) => ({ ...f, routesToPhase: normalizePhase(f.routesToPhase) }))
  }

  const phaseFrozen = (p) => (p === 'P6' && frozen.has('claim')) || (p === 'P9' && (frozen.has('title') || frozen.has('abstract'))) || (p === 'P8' && frozen.has('minutePlan'))
  let revisionRounds = 0
  let unresolved = []
  let retroOut

  try {
    for (let i = 0; i < (env.simulateCalls || 0); i++) await call('P4', 'generate', 'simulated call')
    if (args.postDeliveryReport) {
      if (args.priorRun !== undefined && args.priorRun !== null) {
        const pr = args.priorRun
        const bad = typeof pr !== 'object' || Array.isArray(pr) || (pr.claim !== undefined && pr.claim !== null && typeof pr.claim !== 'string')
        if (bad) warnings.push({ code: 'PRIORRUN_MALFORMED', message: 'args.priorRun ignored; expected { claim, premortem, loadBearing }' })
      }
      retroOut = await call('P10', 'retro', 'post-delivery retro')
      outputs.retro = retroOut
    } else if (isSlice && !highway) {
      for (const id of planned) await step(id)
    } else {
      for (const id of ALL_PHASES) await step(id)
      let open = actionable()
      if (open.length && args.postDeliveryReport === undefined) {
        const budget = env.budget
        if (open.every((f) => phaseFrozen(f.routesToPhase))) {
          decisions.push({ phase: 'P10', decision: 'no revision round', reason: 'every actionable finding routes to a frozen artifact' })
        } else if (budget && budget.total && budget.spent() / budget.total > BUDGET_THRESHOLD) {
          decisions.push({ phase: 'P10', decision: 'no revision round', reason: 'budget above 80 percent' })
        } else {
          revisionRounds = 1
          const idx = Math.min(...open.map((f) => ROUTE_ORDER.indexOf(f.routesToPhase)).filter((i) => i >= 0))
          const from = ROUTE_ORDER[idx] === 'P1' ? 'P3' : ROUTE_ORDER[idx]
          decisions.push({ phase: from, decision: 'revision round 1', reason: `earliest implicated phase of ${open.length} finding(s)` })
          for (const id of ALL_PHASES.slice(ALL_PHASES.indexOf(from))) await step(id, true)
          open = actionable()
        }
      }
      unresolved = open.map((f) => ({ finding: f.finding, severity: f.severity, routesToPhase: f.routesToPhase }))
    }
  } catch (err) {
    if (!(err instanceof Abort)) throw err
    abortedReason = err.reason
    if (current && status[current]) status[current].status = 'aborted'
  }

  let increment = null
  if (isSlice) {
    const blocks = (outputs.P7 && outputs.P7.blocks) || []
    const kinds = { dirt: 'rough dry-run', cobblestone: 'stopwatch dry-run per block', asphalt: 'dry-run with 3-4 people', highway: 'live' }
    increment = { depth, blocks, humanGate: { required: true, kind: kinds[depth] } }
  }

  const provenance = []
  for (const o of Object.values(outputs)) if (o && Array.isArray(o.provenance)) provenance.push(...o.provenance)
  const problems = []
  const ids = args.evidenceText ? args.evidenceText.match(new RegExp(idPattern.replace(/^\^/, '').replace(/\$$/, ''), 'g')) || [] : null
  for (const p of provenance) {
    if (!p.sourceId && !p.marking) problems.push(`claim without source or marking: ${p.claim}`)
    else if (p.sourceId && ids && !ids.includes(p.sourceId)) problems.push(`unknown source id ${p.sourceId}`)
  }
  if (JSON.stringify(outputs).includes(MARKER)) problems.push('placeholder evidence marker present')
  gate('evidence', 'run', problems.length ? 'fail' : 'pass', problems.length ? problems.join('; ') : 'every claim carries a source or marking')
  gates.sort((a, b) => ['p2-facts', 'p3-why-now', 'p6-claim', 'evidence'].indexOf(a.id) - ['p2-facts', 'p3-why-now', 'p6-claim', 'evidence'].indexOf(b.id))

  const result = {
    spec: '1.0',
    mode,
    claim,
    outputs,
    gates,
    decisions,
    provenance,
    warnings,
    revisionRounds,
    unresolvedFindings: unresolved,
    increment,
    runReport: {
      runId: crypto.createHash('sha256').update(canonical(args)).digest('hex').slice(0, 16),
      specVersion: '1.0',
      implementationVersion: module.exports.implementationVersion,
      phases: planned.map((id) => status[id]),
      calls,
      tokens: null,
      cost: null,
      durationMs: env.replay || !env.now ? null : env.now() - (env.startedAt || 0),
      degradations,
    },
  }
  if (abortedReason) result.abortedReason = abortedReason
  if (args.autonomous === true && isSlice) {
    const reasons = []
    if (!['dirt', 'cobblestone'].includes(depth)) reasons.push(`depth ${depth} always needs the speaker`)
    if (!['booking', 'cfp', 'none'].includes(args.engagement)) reasons.push('engagement not stated')
    if (!Array.isArray(args.pendingYou)) reasons.push('pendingYou not stated')
    else if (args.pendingYou.length) reasons.push(`${args.pendingYou.length} item(s) only the speaker decides`)
    const bad = gates.filter((g) => g.status === 'fail' || g.status === 'open')
    if (bad.length) reasons.push(`gate(s) not passing: ${bad.map((g) => g.id).join(', ')}`)
    if (abortedReason) reasons.push(`run aborted: ${abortedReason}`)
    result.humanGate = { required: reasons.length > 0, reasons }
  }
  return result
}

module.exports = {
  name: 'stub',
  level: 'Full',
  implementationVersion: 'stub-1.0.0',
  limits: LIMITS,
  supports: () => true,
  toolSet: ['Read', 'Grep', 'Glob'],
  run,
}
