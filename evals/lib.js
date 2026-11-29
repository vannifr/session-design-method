'use strict'

const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')

const SCALE_MAX = 4
const INDICATIVE_BELOW = 30

function sha(data) {
  return crypto.createHash('sha256').update(data).digest('hex')
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function round(n) {
  return Math.round(n * 10000) / 10000
}

function mean(xs) {
  return xs.reduce((a, b) => a + b, 0) / xs.length
}

function stdev(xs) {
  if (xs.length < 2) return 0
  const m = mean(xs)
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1))
}

function canonical(value) {
  return `${JSON.stringify(sortKeys(value), null, 2)}\n`
}

function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys)
  if (v && typeof v === 'object') {
    const out = {}
    for (const k of Object.keys(v).sort()) out[k] = sortKeys(v[k])
    return out
  }
  return v
}

function parseRubric(text) {
  const criteria = {}
  let current = null
  for (const line of text.split('\n')) {
    const h = /^### ([a-z_]+)\s*$/.exec(line)
    if (h) {
      current = h[1]
      criteria[current] = {}
      continue
    }
    const a = /^- ([0-4]): (.+)$/.exec(line)
    if (a && current) criteria[current][a[1]] = a[2]
  }
  return criteria
}

function load(root) {
  const rubricText = fs.readFileSync(path.join(root, 'rubric.md'), 'utf8')
  const cases = {}
  for (const set of ['tune', 'heldout']) {
    const dir = path.join(root, 'cases', set)
    if (!fs.existsSync(dir)) continue
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
      const c = readJson(path.join(dir, f))
      cases[c.id] = { ...c, set }
    }
  }
  const recDir = path.join(root, 'recordings')
  const recordings = fs.existsSync(recDir)
    ? fs.readdirSync(recDir).filter((n) => n.endsWith('.json')).sort().map((f) => ({ file: f, ...readJson(path.join(recDir, f)) }))
    : []
  const opt = (name, fallback) => (fs.existsSync(path.join(root, name)) ? readJson(path.join(root, name)) : fallback)
  return {
    root,
    rubricText,
    rubricSha: sha(rubricText),
    criteria: parseRubric(rubricText),
    cases,
    recordings,
    history: opt('history.json', []),
    baseline: opt('BASELINE.json', null),
    ledger: opt('ledger.json', null),
    calibration: opt('calibration/human-scores.json', { raters: [] }),
  }
}

function baselinePromptSha(ctx) {
  const f = path.join(ctx.root, 'baseline-prompt.md')
  return fs.existsSync(f) ? sha(fs.readFileSync(f)) : null
}

function inputSha(c) {
  return sha(JSON.stringify(sortKeys(c.input)))
}

function parseScorerReply(raw, criteriaIds) {
  let obj
  try {
    obj = JSON.parse(raw)
  } catch {
    return { error: 'scorer reply is not JSON' }
  }
  for (const id of criteriaIds) {
    const v = obj[id]
    if (!Number.isInteger(v) || v < 0 || v > SCALE_MAX) return { error: `scorer reply has no integer 0-${SCALE_MAX} for ${id}` }
  }
  return { scores: Object.fromEntries(criteriaIds.map((id) => [id, obj[id]])) }
}

function validateRecording(rec, ctx, today) {
  const errors = []
  const label = `${rec.case_id}/${rec.arm}`
  const c = ctx.cases[rec.case_id]
  if (!c) return [`${label}: no such case`]
  if (!['method', 'baseline'].includes(rec.arm)) errors.push(`${label}: unknown arm`)
  if (!rec.model_id || !rec.recorded || !rec.expires) errors.push(`${label}: recording lacks model_id, recorded or expires`)
  else if (rec.expires < today) errors.push(`${label}: recording expired ${rec.expires}; action: rescore live (see evals/LIVE.md)`)
  if (rec.rubric_sha !== ctx.rubricSha) errors.push(`${label}: rubric changed since recording; action: rescore live (see evals/LIVE.md)`)
  if (rec.input_sha !== inputSha(c)) errors.push(`${label}: case input changed since recording; action: rerun live`)
  if (!rec.scorer || !rec.scorer.model) errors.push(`${label}: scorer model missing`)
  else if (rec.scorer.model === rec.model_id) errors.push(`${label}: scorer must be a different model than the generator`)
  if (!Array.isArray(rec.scorer_replies) || rec.scorer_replies.length < 1) errors.push(`${label}: no scorer replies`)
  return errors
}

function scoreRecording(rec, ctx) {
  const ids = Object.keys(ctx.criteria)
  const parsed = rec.scorer_replies.map((r) => parseScorerReply(r, ids))
  const bad = parsed.find((p) => p.error)
  if (bad) return { error: `${rec.case_id}/${rec.arm}: ${bad.error}` }
  const scores = {}
  const spread = {}
  for (const id of ids) {
    const vals = parsed.map((p) => p.scores[id])
    scores[id] = round(mean(vals))
    spread[id] = round(stdev(vals))
  }
  return { scores, spread, runs: parsed.length }
}

function replay(ctx, opts) {
  const today = opts.today
  const errors = []
  const results = []
  const seen = new Set()
  for (const rec of ctx.recordings) {
    if (opts.set && ctx.cases[rec.case_id] && ctx.cases[rec.case_id].set !== opts.set) continue
    const key = `${rec.case_id}/${rec.arm}`
    if (seen.has(key)) errors.push(`${key}: duplicate recording`)
    seen.add(key)
    const errs = validateRecording(rec, ctx, today)
    if (errs.length) {
      errors.push(...errs)
      continue
    }
    const s = scoreRecording(rec, ctx)
    if (s.error) {
      errors.push(s.error)
      continue
    }
    results.push({
      case_id: rec.case_id,
      arm: rec.arm,
      set: ctx.cases[rec.case_id].set,
      generator: rec.model_id,
      scorer: rec.scorer.model,
      scores: s.scores,
      spread: s.spread,
      runs: s.runs,
    })
  }
  for (const c of Object.values(ctx.cases)) {
    if (opts.set && c.set !== opts.set) continue
    for (const arm of ['method', 'baseline']) {
      if (!seen.has(`${c.id}/${arm}`)) errors.push(`${c.id}/${arm}: no recording`)
    }
  }
  results.sort((a, b) => (a.case_id + a.arm).localeCompare(b.case_id + b.arm))
  return { errors, results, summary: summarise(results, Object.keys(ctx.criteria)) }
}

function summarise(results, ids) {
  const out = {}
  for (const arm of ['method', 'baseline']) {
    for (const set of ['tune', 'heldout', 'all']) {
      const rows = results.filter((r) => r.arm === arm && (set === 'all' || r.set === set))
      if (!rows.length) continue
      const scores = {}
      for (const id of ids) scores[id] = round(mean(rows.map((r) => r.scores[id])))
      out[`${arm}.${set}`] = { n: rows.length, scores }
    }
  }
  return out
}

function ratchet(ctx, summary) {
  const errors = []
  if (!ctx.history.length) return { errors: ['history.json is empty'], drops: [] }
  for (const h of ctx.history) {
    if (!h.scorer || !h.generator) errors.push(`history ${h.version}: scorer or generator name missing`)
    else if (h.scorer === h.generator) errors.push(`history ${h.version}: scorer equals generator`)
  }
  const last = ctx.history[ctx.history.length - 1]
  const current = summary['method.all']
  if (!current) return { errors: [...errors, 'no method scores to compare'], drops: [] }
  const drops = []
  for (const id of Object.keys(ctx.criteria)) {
    const prev = last.scores[id]
    if (prev === undefined) errors.push(`history ${last.version}: no score for ${id}`)
    else if (round(current.scores[id]) < prev) drops.push({ criterion: id, previous: prev, current: current.scores[id] })
  }
  for (const d of drops) errors.push(`ratchet: ${d.criterion} dropped from ${d.previous} to ${d.current} against version ${last.version}`)
  return { errors, drops }
}

function ledgerCheck(ctx) {
  const errors = []
  const l = ctx.ledger
  if (!l) return ['ledger.json missing']
  if (l.consumed) errors.push('held-out set is consumed: a quality claim from it is void; a new held-out set is needed')
  if (l.sealed_rubric_sha !== ctx.rubricSha) errors.push('rubric changed after the held-out set was sealed: run "consume" to record it; the held-out set is then consumed')
  if (l.sealed_baseline_prompt_sha !== baselinePromptSha(ctx)) errors.push('baseline prompt changed after the held-out set was sealed: run "consume" to record it')
  const heldout = Object.values(ctx.cases).filter((c) => c.set === 'heldout').map((c) => c.id).sort()
  if (JSON.stringify(heldout) !== JSON.stringify([...l.heldout_case_ids].sort())) errors.push('held-out case list differs from the sealed list')
  const tune = new Set(Object.values(ctx.cases).filter((c) => c.set === 'tune').map((c) => c.id))
  for (const id of heldout) if (tune.has(id)) errors.push(`case ${id} is in both sets`)
  return errors
}

function baselineDiff(ctx, summary, opts) {
  const errors = ledgerCheck(ctx)
  const ids = Object.keys(ctx.criteria)
  const m = summary['method.heldout']
  const b = summary['baseline.heldout']
  if (!m || !b) return { errors: [...errors, 'held-out method and baseline scores are both required'], report: null }
  const base = ctx.baseline
  if (!base) errors.push('BASELINE.json missing')
  else {
    if (base.rubric_sha !== ctx.rubricSha) errors.push('BASELINE.json was made with another rubric; rescore the baseline')
    for (const id of ids) {
      if (base.baseline_heldout[id] !== b.scores[id]) errors.push(`baseline moved on ${id}: file ${base.baseline_heldout[id]}, recordings ${b.scores[id]}`)
    }
  }
  const min = (base && base.min_delta) || {}
  const delta = {}
  const failing = []
  for (const id of ids) {
    delta[id] = round(m.scores[id] - b.scores[id])
    const need = min[id] === undefined ? 0 : min[id]
    if (delta[id] < need) failing.push(id)
  }
  for (const id of failing) errors.push(`baseline diff: ${id} delta ${delta[id]} is below the required ${min[id] === undefined ? 0 : min[id]}`)
  const paired = Object.values(ctx.cases)
    .filter((c) => c.set === 'heldout')
    .map((c) => {
      const mr = (opts.results || []).find((r) => r.case_id === c.id && r.arm === 'method')
      const br = (opts.results || []).find((r) => r.case_id === c.id && r.arm === 'baseline')
      if (!mr || !br) return null
      const ms = mean(ids.map((id) => mr.scores[id]))
      const bs = mean(ids.map((id) => br.scores[id]))
      return { case_id: c.id, delta: round(ms - bs) }
    })
    .filter(Boolean)
    .sort((a, c) => a.case_id.localeCompare(c.case_id))
  const wins = paired.filter((p) => p.delta > 0).length
  const report = {
    n: m.n,
    method: m.scores,
    baseline: b.scores,
    delta,
    paired_case_deltas: paired,
    cases_where_method_wins: wins,
    status: m.n < INDICATIVE_BELOW ? `indicative only: n=${m.n} held-out cases, not statistical evidence` : 'n is large enough for a significance test; none is run here',
  }
  return { errors, report }
}

function calibrate(ctx, summaryResults, opts) {
  const ids = Object.keys(ctx.criteria)
  const raters = ctx.calibration.raters || []
  const spread = {}
  for (const id of ids) {
    const vals = summaryResults.filter((r) => r.arm === 'method').map((r) => r.spread[id])
    spread[id] = vals.length ? round(mean(vals)) : null
  }
  const per = []
  for (const rater of raters) {
    const diffs = []
    for (const [caseId, human] of Object.entries(rater.scores)) {
      const res = summaryResults.find((r) => r.case_id === caseId && r.arm === 'method')
      if (!res) continue
      for (const id of ids) if (human[id] !== undefined) diffs.push({ id, d: Math.abs(human[id] - res.scores[id]), caseId })
    }
    const caseCount = new Set(diffs.map((x) => x.caseId)).size
    const byCrit = {}
    for (const id of ids) {
      const ds = diffs.filter((x) => x.id === id).map((x) => x.d)
      byCrit[id] = ds.length ? { mean_abs_diff: round(mean(ds)), within_one: round(ds.filter((d) => d <= 1).length / ds.length), n: ds.length } : null
    }
    per.push({ rater: rater.id, cases: caseCount, by_criterion: byCrit })
  }
  const errors = []
  const scoredCases = per.length ? Math.min(...per.map((p) => p.cases)) : 0
  if (opts.requireHuman && (!per.length || scoredCases < 5)) errors.push(`calibration needs human scores for at least 5 cases; have ${scoredCases}`)
  return {
    errors,
    report: {
      status: per.length ? (scoredCases < INDICATIVE_BELOW ? `indication only: ${scoredCases} human-scored cases, never statistical proof` : 'sample size permits a formal agreement statistic; none is computed here') : 'pending-human: no human scores yet',
      scorer_spread_mean_stdev_over_repeated_scores: spread,
      raters: per,
    },
  }
}

function ingest(ctx, live, opts) {
  const c = ctx.cases[live.case_id]
  if (!c) throw new Error(`no such case ${live.case_id}`)
  const expires = new Date(`${opts.today}T00:00:00Z`)
  expires.setUTCDate(expires.getUTCDate() + 180)
  return {
    case_id: live.case_id,
    arm: live.arm,
    version: opts.version,
    synthetic: false,
    model_id: live.generator_model,
    recorded: opts.today,
    expires: expires.toISOString().slice(0, 10),
    rubric_sha: ctx.rubricSha,
    input_sha: inputSha(c),
    scorer: { model: live.scorer_model },
    output: live.output,
    scorer_replies: live.scorer_replies,
  }
}

module.exports = { load, replay, ratchet, baselineDiff, calibrate, ledgerCheck, ingest, canonical, sha, inputSha, baselinePromptSha, parseRubric, round, SCALE_MAX }
