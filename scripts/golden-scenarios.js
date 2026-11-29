'use strict'

function personas(n) {
  return Array.from({ length: n }, (_, i) => ({
    name: `Persona ${i}`,
    entryState: 'curious but skeptical',
    privateWorry: 'this will be another hype talk',
    canNowSentence: `can now do thing ${i}`,
  }))
}

function baseResponses(list) {
  const out = {
    'P3 why-now attempt 1': {
      couldNotHaveBeenGivenTwoYearsAgo: true,
      willBeCommonKnowledgeInThreeYears: true,
      passesBothHalves: true,
      namedCompetitors: ['Talk A'],
      differentiationStatement: 'uses a novel structure',
      differentiationIsJustDeliveryStyle: false,
      formatChoiceJustified: true,
      formatChoiceReasoning: 'format fits the claim',
    },
    'P3 gate check 1': { passesGate: true, reason: 'ok' },
    'P5 pre-mortem': { failureModes: [] },
    'P7 load-bearing + coherence': { loadBearingBlock: 'the exercise', sitsInSpeakersStrongestArea: true, claimInstrumentMatch: true, formatPayloadMatch: true },
    'P9 title/abstract audit': { tenSecondClarityTest: true, honestAboutWhatWasBuilt: true, freezeDisciplineOk: true, passesGate: true, recommendation: 'keep as-is' },
    'P11 dry-run plan': {
      rungs: [
        { rung: 1, whatToTest: 'full session on paper', suggestedTiming: 'before the minute plan is final' },
        { rung: 2, whatToTest: 'talk-aloud with AI', suggestedTiming: 'after the deck exists' },
        { rung: 3, whatToTest: 'riskiest exercise with 3 people', suggestedTiming: 'one week before' },
        { rung: 4, whatToTest: 'full run with an audience', suggestedTiming: 'two days before' },
      ],
    },
    'Final report': 'stub synthesis',
  }
  for (const p of list) out[`P10 review: ${p.name}`] = { findings: [], acceptRejectPrediction: 'accept' }
  out['P10 review: Programme committee (cutting a large field down)'] = { findings: [], acceptRejectPrediction: 'accept' }
  return out
}

function baseArgs(list, extra) {
  return {
    speakerInventory: 'ten years of platform engineering',
    conferenceName: 'Test Conf',
    existingDraft: { personas: list, claim: 'Existing single claim, reused as-is', title: 'Existing Title', abstract: 'Existing abstract text.' },
    ...extra,
  }
}

const FINDINGS = {
  'other': { rung: 4, category: 'other', note: 'unplanned finding', severity: 'medium' },
  'cut': { rung: 4, category: 'cut', note: 'cut a block', severity: 'low' },
  'p7': { rung: 3, category: 'difficulty-miscalibrated', note: 'too hard', severity: 'high' },
  'p6': { rung: 3, category: 'discovery-doesnt-fire', note: 'no aha', severity: 'high' },
  'p8': { rung: 4, category: 'timing-overrun', note: 'runs long', severity: 'high' },
}

function deliveryResponses(list) {
  return {
    'P5 pre-mortem': { failureModes: [] },
    'P7 load-bearing + coherence': {
      loadBearingBlock: 'the exercise',
      sitsInSpeakersStrongestArea: true,
      claimInstrumentMatch: true,
      formatPayloadMatch: true,
      blocks: [{ purpose: 'opening', durationMinutes: 5, learningMechanisms: ['prediction-before-reveal'], tracesToClaimHow: 'sets up the claim' }],
      diagnosticExercise: null,
      exerciseArtifact: { content: 'Exercise instructions v1', changes: [{ summary: 'generated from scratch', reason: 'no draft was supplied' }] },
    },
    'P7½ instruction stress test': { issuesFound: [], timingImpactMinutes: 0, passesGate: true, measurementClaimMismatch: { found: false, note: null } },
    'P8 minute plan generation': { content: 'Minute plan v1', changes: [{ summary: 'generated from scratch', reason: 'no draft was supplied' }] },
    'P8 structure + timing': { totalsUnderSlot: true, passesGate: true, materialsListComplete: true, noUnavoidableDependency: true, issues: [] },
    'P8¾ deck outline generation': { content: 'Deck outline v1', changes: [{ summary: 'generated from scratch', reason: 'no draft was supplied' }] },
    'P8¾ — deck/visual craft check': { slideCount: 10, claimVisuallyAnchored: true, passesGate: true, issues: [] },
    'P9 title/abstract audit': { tenSecondClarityTest: true, honestAboutWhatWasBuilt: true, freezeDisciplineOk: true, passesGate: true, recommendation: 'keep as-is' },
    'Quality checklist': { items: [{ section: 'A', item: 'Theme fit demonstrable without quoting the theme back', status: 'satisfied', evidence: 'P1/P2 ran', waivedReason: null }] },
    'P11 dry-run plan': baseResponses(list)['P11 dry-run plan'],
    'Final report': 'stub synthesis',
    ...Object.fromEntries(list.map((p) => [`P10 review: ${p.name}`, { findings: [], acceptRejectPrediction: 'accept' }])),
    'P10 review: Programme committee (cutting a large field down)': { findings: [], acceptRejectPrediction: 'accept' },
  }
}

function scenarios() {
  const list = personas(2)
  const out = {
    'base-talk': { args: baseArgs(list), agentResponses: baseResponses(list) },
    'event-date': { args: baseArgs(list, { eventDate: '2027-03-01' }), agentResponses: baseResponses(list) },
    'submission': { args: baseArgs(list, { mode: 'submission' }), agentResponses: baseResponses(list) },
    'delivery': { args: baseArgs(list, { mode: 'delivery' }), agentResponses: deliveryResponses(list) },
  }
  for (const [name, f] of Object.entries(FINDINGS)) {
    out[`route-${name}`] = { args: baseArgs(list, { mode: 'delivery', dryRunFindings: [f] }), agentResponses: deliveryResponses(list) }
  }
  return out
}

module.exports = { scenarios }
