import { REVISION_BUDGET_THRESHOLD, SLICE_HUMAN_GATE_KIND } from '../core/constants';
import type { Data } from '../core/types';

const ROUTE_ORDER = ['P1', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P8q', 'P9'];
const GATE_IDS = ['p2-facts', 'p3-why-now', 'p6-claim', 'evidence'];
const MARKER = '[EVIDENCE NEEDED';
const normalizePhase = (p: Data) => (p === 'P8¾' ? 'P8q' : p);

interface TraceEntry {
  phase: string;
  kind: string;
  label: string;
  answer: Data;
  filled?: Data;
}

export function buildSpecResult(input: Data): Data {
  const { args, plan, flat, seq, calls, nulls, preClaim, budget, implementationVersion, runId } = input;
  const { mode, isSlice, highway, delivery, depth, planned, frozen, idPattern } = plan;
  const abortedReason: string | null = input.abortedReason;
  const warnings: Data[] = plan.warnings.slice();
  const decisions: Data[] = [];
  const degradations: Data[] = [];

  const byPhase: Data = {};
  for (const s of seq) {
    byPhase[s.phase] = byPhase[s.phase] || { calls: 0, nulls: 0 };
    byPhase[s.phase].calls++;
    if (s.answer === null) byPhase[s.phase].nulls++;
  }
  const lastPhase = seq.length ? seq[seq.length - 1].phase : null;
  const lastOf = (pred: (s: TraceEntry) => boolean): TraceEntry | null => {
    for (let i = seq.length - 1; i >= 0; i--) if (pred(seq[i]) && seq[i].answer !== null) return seq[i];
    return null;
  };
  const answerOf = (pred: (s: TraceEntry) => boolean): Data => {
    const s = lastOf(pred);
    return s ? s.filled || s.answer : null;
  };
  const seenDeg = new Set<string>();
  for (const n of nulls) {
    if (seenDeg.has(n)) continue;
    seenDeg.add(n);
    degradations.push({ mustId: 'SDM-021', phase: n, message: `an agent call in ${n} returned no answer` });
  }

  const skipReason = (id: string): string | null => {
    if (!planned.includes(id)) return null;
    if (args.postDeliveryReport) return null;
    if (!isSlice || highway) {
      if (delivery && ['P1', 'P2', 'P3'].includes(id)) return 'positioning settled at submission';
      if (id === 'P1' && !args.priorProgrammeText) return 'no priorProgrammeText supplied';
      if (id === 'P2' && !args.cfpText) return 'no cfpText supplied';
      if (!delivery && !mode && id === 'P8' && !args.minutePlanDraftText) return 'no minutePlanDraftText supplied';
      if (!delivery && !mode && id === 'P8q' && !args.deckOutlineText) return 'no deckOutlineText supplied';
    }
    if (id === 'P6' && frozen.includes('claim') && !(byPhase.P6 && byPhase.P6.calls)) return 'claim is frozen; the existing draft claim is kept';
    return null;
  };

  const phases: Data[] = [];
  for (const id of planned) {
    const c = byPhase[id] || { calls: 0, nulls: 0 };
    const why = skipReason(id);
    let status: string;
    if (why && c.calls === 0) status = 'skipped';
    else if (abortedReason && id === lastPhase) status = 'aborted';
    else if (c.nulls > 0) status = 'degraded';
    else if (c.calls > 0) status = 'ran';
    else status = abortedReason ? 'not-reached' : isSlice && !highway ? 'skipped' : 'not-reached';
    const entry: Data = { id, status, calls: c.calls };
    if (status === 'skipped') {
      entry.reason = why || 'not part of this slice depth';
      decisions.push({ phase: id, decision: 'skipped', reason: entry.reason });
    }
    phases.push(entry);
  }

  const outputs: Data = {};
  const setOut = (id: string, v: Data) => {
    if (v !== null && v !== undefined) outputs[id] = v;
  };
  const gates: Data[] = [];
  const addGate = (id: string, phase: string, status: string, reason: string) => gates.push({ id, phase, status, reason });

  setOut('P1', answerOf((s) => s.phase === 'P1'));
  const p2raw = answerOf((s) => s.phase === 'P2' && s.kind === 'generate');
  const p2gate = lastOf((s) => s.phase === 'P2' && s.kind === 'gate');
  if (p2raw) {
    const used: Data[] = Array.isArray(p2raw.inferredFactsUsedInAnyArgument) ? p2raw.inferredFactsUsedInAnyArgument : [];
    if (!used.length) {
      outputs.P2 = p2raw;
      addGate('p2-facts', 'P2', 'pass', 'no inferred fact is used in an argument');
    } else if (!p2gate) {
      outputs.P2 = p2raw;
      addGate('p2-facts', 'P2', 'open', 'fact gate gave no answer');
    } else {
      const verdicts: Data[] = Array.isArray((p2gate.filled || p2gate.answer).verdicts) ? (p2gate.filled || p2gate.answer).verdicts : [];
      const dropped = new Set(verdicts.filter((v) => v.verdict === 'dropped').map((v) => v.fact));
      const undecided = used.filter((f) => !verdicts.some((v) => v.fact === f && (v.verdict === 'dropped' || v.verdict === 'confirmed')));
      for (const f of dropped) decisions.push({ phase: 'P2', decision: 'dropped fact', reason: f });
      outputs.P2 = { ...p2raw, inferredFactsUsedInAnyArgument: used.filter((f) => !dropped.has(f)) };
      if (dropped.size) addGate('p2-facts', 'P2', 'fail', `${dropped.size} inferred fact(s) dropped`);
      else if (undecided.length) addGate('p2-facts', 'P2', 'open', `${undecided.length} inferred fact(s) without a verdict`);
      else addGate('p2-facts', 'P2', 'pass', 'all inferred facts confirmed');
    }
  }
  const p3 = answerOf((s) => s.phase === 'P3' && s.kind === 'generate');
  if (p3) {
    outputs.P3 = p3;
    const rawP3 = (lastOf((s) => s.phase === 'P3' && s.kind === 'generate') as TraceEntry).answer;
    const verdict = typeof rawP3.passesBothHalves === 'boolean' ? rawP3.passesBothHalves : null;
    if (verdict === null) addGate('p3-why-now', 'P3', 'open', 'no verdict in the P3 answer');
    else addGate('p3-why-now', 'P3', verdict ? 'pass' : 'fail', rawP3.reason || (verdict ? 'passes both halves' : 'fails at least one half'));
  }
  setOut('P4', answerOf((s) => s.phase === 'P4' && s.label !== 'simulated call'));
  setOut('P5', answerOf((s) => s.phase === 'P5'));
  setOut('P6', answerOf((s) => s.phase === 'P6' && s.kind === 'generate'));
  const p6gates = seq.filter((s: TraceEntry) => s.phase === 'P6' && s.kind === 'gate');
  const lastGate = p6gates.length ? p6gates[p6gates.length - 1] : null;
  if (lastGate) {
    if (lastGate.answer === null) addGate('p6-claim', 'P6', 'open', 'claim gate gave no answer');
    else if (typeof lastGate.answer.passesGate !== 'boolean') addGate('p6-claim', 'P6', 'open', 'no verdict in the claim gate answer');
    else {
      const ok = lastGate.answer.passesGate === true;
      addGate('p6-claim', 'P6', ok ? 'pass' : 'fail', lastGate.answer.reason || (ok ? 'claim passes the gate' : 'claim fails the gate'));
    }
  } else if (byPhase.P6 && byPhase.P6.calls && byPhase.P6.nulls === byPhase.P6.calls) {
    addGate('p6-claim', 'P6', 'open', 'claim gate gave no answer');
  }
  setOut('P7', answerOf((s) => s.phase === 'P7' && s.label !== 'simulated call'));
  setOut('P8', answerOf((s) => s.phase === 'P8'));
  setOut('P8q', answerOf((s) => s.phase === 'P8q'));
  setOut('P9', answerOf((s) => s.phase === 'P9'));
  const reviews = seq.filter((s: TraceEntry) => s.phase === 'P10' && s.kind === 'review' && s.answer !== null);
  if (reviews.length) outputs.P10 = { findings: reviews.flatMap((s: TraceEntry) => (s.filled || s.answer).findings || []) };
  setOut('retro', answerOf((s) => s.kind === 'retro'));

  let claim: string | null = null;
  if (frozen.includes('claim') && !(byPhase.P6 && byPhase.P6.calls)) claim = (args.existingDraft && args.existingDraft.claim) || null;
  else if (typeof flat.claim === 'string') claim = flat.claim;
  else if (flat.claim && typeof flat.claim === 'object') claim = flat.claim.claim || flat.claim.text || null;
  const claimGate = gates.find((g) => g.id === 'p6-claim');
  if (!claim && preClaim) claim = preClaim;
  if (claimGate && claimGate.status !== 'pass') claim = null;

  const provenance: Data[] = [];
  for (const o of Object.values(outputs) as Data[]) if (o && Array.isArray(o.provenance)) provenance.push(...o.provenance.map((p: Data) => ({ ...p })));
  const problems: string[] = [];
  const ids: string[] | null = args.evidenceText ? args.evidenceText.match(new RegExp(idPattern.replace(/^\^/, '').replace(/\$$/, ''), 'g')) || [] : null;
  for (const p of provenance) {
    if (!p.sourceId && !p.marking) problems.push(`claim without source or marking: ${p.claim}`);
    else if (p.sourceId && ids && !ids.includes(p.sourceId)) problems.push(`unknown source id ${p.sourceId}`);
  }
  if (JSON.stringify(outputs).includes(MARKER)) problems.push('placeholder evidence marker present');
  addGate('evidence', 'run', problems.length ? 'fail' : 'pass', problems.length ? problems.join('; ') : 'every claim carries a source or marking');
  gates.sort((a, b) => GATE_IDS.indexOf(a.id) - GATE_IDS.indexOf(b.id));

  const actionableOf = (list: Data[]) => list.filter((f) => f.severity !== 'low' && !['none', 'P11'].includes(f.routesToPhase)).map((f) => ({ ...f, routesToPhase: normalizePhase(f.routesToPhase) }));
  const revisionRounds = flat.revisionRounds || 0;
  const firstFindings: Data[] = [];
  let sawReview = false;
  for (const s of seq as TraceEntry[]) {
    if (s.phase === 'P10' && s.kind === 'review' && s.answer !== null) {
      sawReview = true;
      firstFindings.push(...((s.filled || s.answer).findings || []));
    } else if (sawReview && s.phase !== 'P10' && ['P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P8q', 'P9'].includes(s.phase)) break;
  }
  const first = actionableOf(firstFindings);
  if (revisionRounds > 0 && first.length) {
    const idx = Math.min(...first.map((f) => ROUTE_ORDER.indexOf(f.routesToPhase)).filter((i) => i >= 0));
    const from = ROUTE_ORDER[idx] === 'P1' ? 'P3' : ROUTE_ORDER[idx];
    decisions.push({ phase: from, decision: 'revision round 1', reason: `earliest implicated phase of ${first.length} finding(s)` });
  } else if (first.length && !abortedReason && !args.postDeliveryReport) {
    const isFrozen = (p: string) => (p === 'P6' && frozen.includes('claim')) || (p === 'P9' && (frozen.includes('title') || frozen.includes('abstract'))) || (p === 'P8' && frozen.includes('minutePlan'));
    if (first.every((f) => isFrozen(f.routesToPhase))) decisions.push({ phase: 'P10', decision: 'no revision round', reason: 'every actionable finding routes to a frozen artifact' });
    else if (budget && budget.total && budget.spent() / budget.total > REVISION_BUDGET_THRESHOLD) decisions.push({ phase: 'P10', decision: 'no revision round', reason: 'budget above 80 percent' });
  }
  const unresolvedSeen = new Set<string>();
  const unresolved: Data[] = [];
  for (const f of flat.unresolvedFindings || []) {
    const item = { finding: f.finding, severity: f.severity, routesToPhase: normalizePhase(f.routesToPhase) };
    const key = `${item.finding}|${item.routesToPhase}`;
    if (!unresolvedSeen.has(key)) {
      unresolvedSeen.add(key);
      unresolved.push(item);
    }
  }

  let increment: Data = null;
  if (isSlice) {
    const inc = flat.increment && typeof flat.increment === 'object' ? flat.increment : {};
    increment = { ...inc, depth, blocks: inc.blocks || (outputs.P7 && outputs.P7.blocks) || [], humanGate: { required: true, kind: SLICE_HUMAN_GATE_KIND[depth] } };
  }

  const result: Data = {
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
      runId,
      specVersion: '1.0',
      implementationVersion,
      phases,
      calls,
      tokens: null,
      cost: null,
      durationMs: null,
      degradations,
    },
  };
  if (abortedReason) result.abortedReason = abortedReason;
  if (args.autonomous === true && isSlice) {
    const reasons: string[] = [];
    if (!['dirt', 'cobblestone'].includes(depth)) reasons.push(`depth ${depth} always needs the speaker`);
    if (!['booking', 'cfp', 'none'].includes(args.engagement)) reasons.push('engagement not stated');
    if (!Array.isArray(args.pendingYou)) reasons.push('pendingYou not stated');
    else if (args.pendingYou.length) reasons.push(`${args.pendingYou.length} item(s) only the speaker decides`);
    const bad = gates.filter((g) => g.status === 'fail' || g.status === 'open');
    if (bad.length) reasons.push(`gate(s) not passing: ${bad.map((g) => g.id).join(', ')}`);
    if (abortedReason) reasons.push(`run aborted: ${abortedReason}`);
    result.humanGate = { required: reasons.length > 0, reasons };
  }
  return result;
}
