'use strict'
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const { lib } = require('./support')

const trace = (phase, kind, answer, extra) => ({ phase, kind, label: `${phase} ${kind}`, answer, ...extra })

function result(over) {
  const args = over.args || { speakerInventory: 'x' }
  const plan = lib.planRun(args, over.config || {})
  return lib.buildSpecResult({ args, plan, flat: over.flat || {}, seq: over.seq || [], calls: (over.seq || []).length, nulls: over.nulls || [], preClaim: over.preClaim || null, abortedReason: over.abortedReason || null, budget: over.budget, implementationVersion: 'unit', runId: 'r', ...over.extra })
}

const full = [
  trace('P1', 'generate', { a: 1 }),
  trace('P2', 'generate', { inferredFactsUsedInAnyArgument: ['f1', 'f2'], provenance: [{ claim: 'c', sourceId: 'EV-1' }] }),
  trace('P2', 'gate', { verdicts: [{ fact: 'f1', verdict: 'confirmed' }, { fact: 'f2', verdict: 'confirmed' }] }),
  trace('P3', 'generate', { passesBothHalves: true, reason: 'why' }),
  trace('P4', 'generate', { p: 1 }),
  trace('P5', 'generate', { j: 1 }),
  trace('P6', 'generate', { claim: 'cl' }),
  trace('P6', 'gate', { passesGate: true, reason: 'ok' }),
  trace('P7', 'generate', { blocks: [1] }),
  trace('P8', 'review', { m: 1 }),
  trace('P8q', 'review', { q: 1 }),
  trace('P9', 'review', { t: 1 }),
  trace('P10', 'review', { findings: [{ finding: 'f', severity: 'high', routesToPhase: 'P4' }] }),
  trace('P10', 'review', { findings: [{ finding: 'g', severity: 'low', routesToPhase: 'P5' }] }, { filled: { findings: [{ finding: 'g2', severity: 'low', routesToPhase: 'P5' }] } }),
  trace('P10', 'retro', { r: 1 })
]

function scenarios() {
  const S = {}
  S.full = result({ args: { speakerInventory: 'x', mode: 'submission', evidenceText: 'EV-1', cfpText: 'c', priorProgrammeText: 'p' }, flat: { claim: 'cl', revisionRounds: 1 }, seq: full })
  S.skipDelivery=result({args:{speakerInventory:'x',mode:'delivery'}})
  S.skipSubmission=result({args:{speakerInventory:'x',mode:'submission'}})
  S.skipDefault=result({args:{speakerInventory:'x'}})
  S.skipDefaultGiven=result({args:{speakerInventory:'x',priorProgrammeText:'p',cfpText:'c',minutePlanDraftText:'m',deckOutlineText:'d'}})
  S.sliceDirt=result({args:{speakerInventory:'x',mode:'slice',depth:'dirt',autonomous:true,engagement:'cfp',pendingYou:[]},flat:{claim:{text:'tc'},increment:{k:1}},seq:[trace('P6','generate',{claim:'x'}),trace('P7','generate',{blocks:['b']})]})
  S.sliceHigh=result({args:{speakerInventory:'x',mode:'slice',depth:'highway'}})
  S.sliceFrozen=result({args:{speakerInventory:'x',mode:'slice',depth:'dirt',frozenArtifacts:['claim'],existingDraft:{claim:'old'}}})
  S.claimObj=result({args:{speakerInventory:'x'},flat:{claim:{claim:'oc'}}})
  S.claimPre=result({args:{speakerInventory:'x'},preClaim:'pre'})
  S.claimGateFail=result({args:{speakerInventory:'x'},flat:{claim:'cl'},seq:[trace('P6','gate',{passesGate:false})]})
  S.claimGateNull=result({args:{speakerInventory:'x'},flat:{claim:'cl'},seq:[trace('P6','gate',null)],nulls:['P6','P6']})
  S.p6allnull=result({args:{speakerInventory:'x'},seq:[trace('P6','generate',null)],nulls:['P6']})
  S.p2nogate=result({seq:[trace('P2','generate',{inferredFactsUsedInAnyArgument:['a']})]})
  S.p2none=result({seq:[trace('P2','generate',{})]})
  S.p2gateNoVerdicts=result({seq:[trace('P2','generate',{inferredFactsUsedInAnyArgument:['a']}),trace('P2','gate',{})]})
  S.aborted=result({args:{speakerInventory:'x',mode:'submission'},seq:[trace('P3','generate',{passesBothHalves:true}),trace('P4','generate',null)],nulls:['P4'],abortedReason:'MAX_AGENTS_EXCEEDED'})
  S.evBad=result({args:{speakerInventory:'x',evidenceText:'EV-1'},seq:[trace('P4','generate',{provenance:[{claim:'a'},{claim:'b',sourceId:'EV-2'},{claim:'c',sourceId:'EV-1'}],n:'[EVIDENCE NEEDED'})]})
  S.frozenRoutes=result({args:{speakerInventory:'x',frozenArtifacts:['title','minutePlan']},seq:[trace('P10','review',{findings:[{finding:'a',severity:'high',routesToPhase:'P9'},{finding:'b',severity:'medium',routesToPhase:'P8'},{finding:'c',severity:'low',routesToPhase:'P4'},{finding:'d',severity:'high',routesToPhase:'none'},{finding:'e',severity:'high',routesToPhase:'P11'}]})]})
  S.frozenAbs=result({args:{speakerInventory:'x',frozenArtifacts:['abstract']},seq:[trace('P10','review',{findings:[{finding:'a',severity:'high',routesToPhase:'P9'}]})]})
  S.notFrozenBudgetLow=result({seq:[trace('P10','review',{findings:[{finding:'a',severity:'high',routesToPhase:'P4'}]})],budget:{total:100,spent:()=>80}})
  S.budgetNoTotal=result({seq:[trace('P10','review',{findings:[{finding:'a',severity:'high',routesToPhase:'P4'}]})],budget:{total:0,spent:()=>80}})
  S.postDelivery=result({args:{speakerInventory:'x',postDeliveryReport:{}},seq:[trace('P10','review',{findings:[{finding:'a',severity:'high',routesToPhase:'P4'}]})]})
  S.abortedNoRound=result({seq:[trace('P10','review',{findings:[{finding:'a',severity:'high',routesToPhase:'P4'}]})],abortedReason:'X',budget:{total:100,spent:()=>99}})
  S.breakAfter=result({flat:{revisionRounds:1},seq:[trace('P10','review',{findings:[{finding:'a',severity:'high',routesToPhase:'P4'}]}),trace('P4','generate',{}),trace('P10','review',{findings:[{finding:'z',severity:'high',routesToPhase:'P1'}]})]})
  S.revisionP1=result({flat:{revisionRounds:2},seq:[trace('P10','review',{findings:[{finding:'a',severity:'high',routesToPhase:'P1'},{finding:'b',severity:'high',routesToPhase:'P8¾'}]})]})
  S.simulated=result({seq:[{phase:'P4',kind:'generate',label:'simulated call',answer:{s:1}},{phase:'P7',kind:'generate',label:'simulated call',answer:{s:1}}]})
  S.agent=result({args:{speakerInventory:'x',mode:'slice',depth:'cobblestone',autonomous:true,engagement:'none',pendingYou:['q','r']},abortedReason:'AGENT_CALL_CAP_EXCEEDED',seq:[trace('P6','gate',{passesGate:false})]})
  S.agent2=result({args:{speakerInventory:'x',mode:'slice',autonomous:true,engagement:'weird'}})
  return JSON.parse(JSON.stringify(S))
}

test('whole-result snapshots for the spec result mapping', () => {
  const expected = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'spec-result.json'), 'utf8'))
  const actual = scenarios()
  assert.deepStrictEqual(Object.keys(actual), Object.keys(expected))
  for (const key of Object.keys(expected)) assert.deepStrictEqual(actual[key], expected[key], key)
})
