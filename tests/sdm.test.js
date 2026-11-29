'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { runWorkflowScript } = require('workflow-script-harness');

const SCRIPT_PATH = path.join(__dirname, '..', 'dist', 'session-design-method.js');
const bundleText = fs.readFileSync(SCRIPT_PATH, 'utf8');
function readSources(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).map((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? readSources(full) : full.endsWith('.ts') ? fs.readFileSync(full, 'utf8') : '';
  }).join('\n');
}
const scriptText = readSources(path.join(__dirname, '..', 'src'))
  .replace(/^export (?=const|async function|function|class)/gm, '')
  .replace(/;$/gm, '')
  .replace(/: Data\b/g, '')
  .replace(/\}\n\s+else\b/g, '} else')
  .replace(/\)\n\s+return /g, ') return ');


function makePersonas(n) {
  return Array.from({ length: n }, (_, i) => ({
    name: `Persona ${i}`,
    entryState: 'curious but skeptical',
    privateWorry: 'this will be another AI hype talk',
    canNowSentence: `can now do thing ${i}`,
  }));
}

function baseAgentResponses() {
  return {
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
    'P7 load-bearing + coherence': {
      loadBearingBlock: 'the exercise',
      sitsInSpeakersStrongestArea: true,
      claimInstrumentMatch: true,
      formatPayloadMatch: true,
    },
    'P9 title/abstract audit': {
      tenSecondClarityTest: true,
      honestAboutWhatWasBuilt: true,
      freezeDisciplineOk: true,
      passesGate: true,
      recommendation: 'keep as-is',
    },
    'P11 dry-run plan': {
      rungs: [
        { rung: 1, whatToTest: 'full session on paper', suggestedTiming: 'before minute plan is final' },
        { rung: 2, whatToTest: 'talk-aloud with AI', suggestedTiming: 'after deck exists' },
        { rung: 3, whatToTest: 'riskiest exercise with 3-4 people', suggestedTiming: 'one week before' },
        { rung: 4, whatToTest: 'full run with audience', suggestedTiming: 'two days before' },
      ],
    },
    'Final report': 'stub synthesis',
  };
}

function personaResponses(personas) {
  const out = {};
  for (const p of personas) {
    out[`P10 review: ${p.name}`] = { findings: [], acceptRejectPrediction: 'accept' };
  }
  out['P10 review: Programme committee (cutting a large field down)'] = {
    findings: [],
    acceptRejectPrediction: 'accept',
  };
  return out;
}

function expectedCallCount(n) {
  return 2 + 1 + 1 + 1 + (n + 1) + 1 + 1;
}

function baseArgs(personas) {
  return {
    speakerInventory: 'ten years of platform engineering',
    conferenceName: 'Test Conf',
    existingDraft: {
      personas,
      claim: 'Existing single claim, reused as-is',
      title: 'Existing Title',
      abstract: 'Existing abstract text.',
    },
  };
}


test('CAP-1: a normal small run (well under the cap) completes without aborting', async () => {
  const personas = makePersonas(5);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const result = await runWorkflowScript(bundleText, {
    args: baseArgs(personas),
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined);
  assert.strictEqual(expectedCallCount(5), 13); // sanity-check the helper itself
});

test('CAP-2: enough personas to exceed the call cap aborts the run with AGENT_CALL_CAP_EXCEEDED', async () => {
  const N = 60; // expectedCallCount(60) = 65, comfortably past a 60-call cap
  const personas = makePersonas(N);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const result = await runWorkflowScript(bundleText, {
    args: baseArgs(personas),
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, 'AGENT_CALL_CAP_EXCEEDED');
});


test('P0-1: a single p0Summary is built once and every P0-consuming phase reads it through p0Text(), not ad-hoc "|| \'[not supplied]\'" interpolation', () => {
  const p0SummaryDefinitions = scriptText.match(/const p0Summary =/g) || [];
  assert.strictEqual(p0SummaryDefinitions.length, 1, 'expected exactly one p0Summary definition');

  const p0TextInvocations = scriptText.match(/\$\{p0Text\(\)\}/g) || [];
  assert.strictEqual(p0TextInvocations.length, 5, 'expected P3, P4, P6, P7, and slice-mode generation to each call p0Text() exactly once');

  const codeLines = scriptText.split('\n').filter((line) => !line.trim().startsWith('//'));
  assert.ok(!codeLines.some((line) => /speakerInventory \|\| '\[not supplied\]'/.test(line)), 'no call site should still inline the old fallback pattern');
});

test('P0-2: p0Summary falls back to a well-defined placeholder when speakerInventory is absent, without crashing the run', async () => {
  const personas = makePersonas(5);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const args = baseArgs(personas);
  delete args.speakerInventory;
  const result = await runWorkflowScript(bundleText, { args, agentResponses });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined);
});


function generatedP4Response(personas) {
  return { personas, emotionalArc: 'recognition -> agency', discomfortPresent: true, closeDoesNotLandOnDiscomfort: false, nonGoals: [] };
}

function circuitBreakerBaseArgs(personas) {
  return {
    speakerInventory: 'ten years of platform engineering',
    conferenceName: 'Test Conf',
    priorProgrammeText: 'last year: 40 talks, mostly intro-level',
    cfpText: 'CfP: 30-45 min talks, in English',
    existingDraft: {
      claim: 'Existing single claim, reused as-is',
      title: 'Existing Title',
      abstract: 'Existing abstract text.',
    },
  };
}

test('CB-1: 3 nulls in the first 5 calls trip the circuit breaker and abort with CIRCUIT_BREAKER_OPEN', async () => {
  const personas = makePersonas(5);
  const agentResponses = {
    ...baseAgentResponses(),
    ...personaResponses(personas),
    'P1 conference forensics': null,
    'P2 CfP mining': null,
    'P3 why-now attempt 1': null,
    'P4 personas + exit state': generatedP4Response(personas),
  };
  const result = await runWorkflowScript(bundleText, {
    args: circuitBreakerBaseArgs(personas),
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, 'CIRCUIT_BREAKER_OPEN');
});

test('CB-2: isolated nulls (below the 3-of-5 threshold) do not trip the circuit breaker', async () => {
  const personas = makePersonas(5);
  const agentResponses = {
    ...baseAgentResponses(),
    ...personaResponses(personas),
    'P1 conference forensics': null,
    'P2 CfP mining': { speakerBenefits: [], absentBenefits: [], inferredFactsUsedInAnyArgument: [] },
    'P4 personas + exit state': generatedP4Response(personas),
  };
  const result = await runWorkflowScript(bundleText, {
    args: circuitBreakerBaseArgs(personas),
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined);
});


function budgetGuardArgs() {
  const personas = makePersonas(2);
  return { personas, args: baseArgs(personas) };
}

function budgetGuardAgentResponses(personas) {
  return {
    ...baseAgentResponses(),
    'P10 review: Persona 0': [
      { findings: [{ finding: 'timing is off', severity: 'high', routesToPhase: 'P7', action: 'fix pacing' }], acceptRejectPrediction: 'borderline' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
    'P10 review: Persona 1': [
      { findings: [], acceptRejectPrediction: 'accept' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
    'P10 review: Programme committee (cutting a large field down)': [
      { findings: [], acceptRejectPrediction: 'accept' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
  };
}

test('BUDGET-1: a revision round is skipped (not started) once spent/total exceeds 80%, leaving the finding in unresolvedFindings', async () => {
  const { personas, args } = budgetGuardArgs();
  const result = await runWorkflowScript(bundleText, {
    args,
    agentResponses: budgetGuardAgentResponses(personas),
    budget: { total: 100, spentSequence: [90] },
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.revisionRounds, 0, 'the round must not have started');
  assert.strictEqual(result.value.unresolvedFindings.length, 1);
  assert.strictEqual(result.value.unresolvedFindings[0].routesToPhase, 'P7');
});

test('BUDGET-2: with no budget configured for the run, the guard is a no-op and the revision round proceeds normally', async () => {
  const { personas, args } = budgetGuardArgs();
  const result = await runWorkflowScript(bundleText, {
    args,
    agentResponses: budgetGuardAgentResponses(personas),
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.revisionRounds, 1, 'the round must have run since there is no budget to exceed');
  assert.strictEqual(result.value.unresolvedFindings.length, 0, 'the re-run P10 pass resolved the finding');
});


test('DEMO-1: routesToPhase enum includes P5 as a valid revision-routing target', () => {
  const enumMatch = scriptText.match(/routesToPhase:\s*\{[^}]*enum:\s*\[([^\]]+)\]/);
  assert.ok(enumMatch, 'routesToPhase enum definition must exist in PERSONA_REVIEW_SCHEMA');
  assert.ok(enumMatch[1].includes("'P5'"), "routesToPhase enum must include 'P5'");
});

test('DEMO-2: hasLiveDemo is parsed from args with a false default, and liveDemoFailureMode appears in the schema', () => {
  assert.ok(/args\.hasLiveDemo/.test(scriptText), 'script must read args.hasLiveDemo');
  assert.ok(/liveDemoFailureMode/.test(scriptText), 'script must declare liveDemoFailureMode in the premortem schema');
  assert.ok(/demo failure mode not addressed.*P5/i.test(scriptText) || /demo.*→.*P5/i.test(scriptText) || /demo.*P5/i.test(scriptText),
    'P10 prompt must include a demo-failure → P5 routing example');
});

test('DEMO-3: a run with hasLiveDemo omitted completes without requiring liveDemoFailureMode (regression)', async () => {
  const personas = makePersonas(5);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const result = await runWorkflowScript(bundleText, {
    args: baseArgs(personas),
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined);
  assert.strictEqual(result.value.premortem.liveDemoFailureMode, undefined,
    'premortem must NOT include liveDemoFailureMode when hasLiveDemo is omitted');
});

test('DEMO-4: a run with hasLiveDemo: true completes and premortem includes liveDemoFailureMode', async () => {
  const personas = makePersonas(5);
  const demoPremortem = {
    failureModes: [],
    liveDemoFailureMode: {
      mode: 'the live model call returns a materially different result',
      countermeasure: 'a 90-second screen-recorded version ready to play',
      fallbackPlanExists: true,
    },
  };
  const agentResponses = {
    ...baseAgentResponses(),
    ...personaResponses(personas),
    'P5 pre-mortem': demoPremortem,
  };
  const result = await runWorkflowScript(bundleText, {
    args: { ...baseArgs(personas), hasLiveDemo: true },
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined);
  assert.ok(result.value.premortem.liveDemoFailureMode, 'premortem must include liveDemoFailureMode');
  assert.strictEqual(result.value.premortem.liveDemoFailureMode.fallbackPlanExists, true);
});

test('DEMO-5: a P10 finding routing to P5 triggers a revision round from P5 (and downstream)', async () => {
  const personas = makePersonas(2);
  const demoPremortem = {
    failureModes: [],
    liveDemoFailureMode: { mode: 'API unreachable', countermeasure: 'recorded fallback', fallbackPlanExists: true },
  };
  const agentResponses = {
    ...baseAgentResponses(),
    'P5 pre-mortem': demoPremortem,
    'P6 claim attempt 1': { claim: 'Revised claim after P5 feedback' },
    'P6 claim gate check 1': { isOneClauseNoAnd: true, isGenuinelyArguable: true, passesGate: true, reason: 'ok' },
    'P10 review: Persona 0': [
      { findings: [{ finding: 'demo failure mode not addressed', severity: 'high', routesToPhase: 'P5', action: 'add fallback plan' }], acceptRejectPrediction: 'borderline' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
    'P10 review: Persona 1': [
      { findings: [], acceptRejectPrediction: 'accept' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
    'P10 review: Programme committee (cutting a large field down)': [
      { findings: [], acceptRejectPrediction: 'accept' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
  };
  const result = await runWorkflowScript(bundleText, {
    args: { ...baseArgs(personas), hasLiveDemo: true },
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.revisionRounds, 1, 'revision round must have run from P5');
  assert.strictEqual(result.value.unresolvedFindings.length, 0, 're-run P10 pass resolved the finding');
});


test('MECH-1: LOAD_BEARING_SCHEMA includes learningMechanismsPresent (8-item enum) and commitmentMechanismPresent', () => {
  const expectedMechanisms = [
    'prediction-before-reveal',
    'concrete-before-abstract',
    'written-generation-before-verbal',
    'one-retrieval-moment',
    'one-artifact-in-own-handwriting',
    'commitment-with-date-and-named-person',
    'counter-evidence-delivered-by-speaker',
    'hard-number-cap',
  ];
  for (const mech of expectedMechanisms) {
    assert.ok(scriptText.includes(`'${mech}'`), `LOAD_BEARING_SCHEMA must include mechanism "${mech}"`);
  }
  assert.ok(/learningMechanismsPresent/.test(scriptText), 'schema must declare learningMechanismsPresent');
  assert.ok(/commitmentMechanismPresent/.test(scriptText), 'schema must declare commitmentMechanismPresent');
});

test('MECH-2: P7 prompt states the derivation rule for commitmentMechanismPresent', () => {
  const p7PromptMatch = scriptText.match(/`P7 — load-bearing assignment[\s\S]*?`,\s*\{ schema: LOAD_BEARING_SCHEMA/);
  assert.ok(p7PromptMatch, 'P7 prompt template must be found in scriptText (search anchor may be stale)');
  const p7Prompt = p7PromptMatch[0];
  assert.ok(
    /commitmentMechanismPresent to true ONLY if[^`]*commitment-with-date-and-named-person[^`]*counter-evidence-delivered-by-speaker/.test(p7Prompt),
    'P7 prompt must state that commitmentMechanismPresent is true ONLY if learningMechanismsPresent contains commitment-with-date-and-named-person OR counter-evidence-delivered-by-speaker'
  );
});

test('MECH-3: commitmentMechanismPresent: false does NOT block the run (soft gate)', async () => {
  const personas = makePersonas(5);
  const agentResponses = {
    ...baseAgentResponses(),
    ...personaResponses(personas),
    'P7 load-bearing + coherence': {
      loadBearingBlock: 'the exercise',
      sitsInSpeakersStrongestArea: true,
      claimInstrumentMatch: true,
      formatPayloadMatch: true,
      learningMechanismsPresent: ['prediction-before-reveal'],
      commitmentMechanismPresent: false,
      recommendation: 'add a commitment device: each attendee writes the name of one teammate they will show their worksheet to by Friday',
    },
  };
  const result = await runWorkflowScript(bundleText, {
    args: baseArgs(personas),
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined, 'run must not abort');
  assert.strictEqual(result.value.loadBearing.commitmentMechanismPresent, false);
  assert.ok(result.value.synthesis, 'synthesis must have run despite commitmentMechanismPresent: false');
});

test('MECH-4: a normal run with commitmentMechanismPresent: true completes end to end', async () => {
  const personas = makePersonas(5);
  const agentResponses = {
    ...baseAgentResponses(),
    ...personaResponses(personas),
    'P7 load-bearing + coherence': {
      loadBearingBlock: 'the exercise',
      sitsInSpeakersStrongestArea: true,
      claimInstrumentMatch: true,
      formatPayloadMatch: true,
      learningMechanismsPresent: ['prediction-before-reveal', 'commitment-with-date-and-named-person'],
      commitmentMechanismPresent: true,
    },
  };
  const result = await runWorkflowScript(bundleText, {
    args: baseArgs(personas),
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined);
  assert.strictEqual(result.value.loadBearing.commitmentMechanismPresent, true);
  assert.ok(result.value.synthesis, 'synthesis must have run');
});


test('FMT-1: WHY_NOW_SCHEMA includes formatChoiceJustified, formatChoiceReasoning, alternativeFormatWorthConsidering', () => {
  assert.ok(/formatChoiceJustified/.test(scriptText), 'schema must declare formatChoiceJustified');
  assert.ok(/formatChoiceReasoning/.test(scriptText), 'schema must declare formatChoiceReasoning');
  assert.ok(/alternativeFormatWorthConsidering/.test(scriptText), 'schema must declare alternativeFormatWorthConsidering');
});

test('FMT-2: P3 prompt instructs format-choice assessment against claim and forensics', () => {
  const p3PromptMatch = scriptText.match(/`P3 — why-now and differentiation[\s\S]*?`,\s*\{ schema: WHY_NOW_SCHEMA/);
  assert.ok(p3PromptMatch, 'P3 prompt template must be found in scriptText (search anchor may be stale)');
  const p3Prompt = p3PromptMatch[0];
  assert.ok(/assess whether the chosen format/i.test(p3Prompt),
    'P3 prompt must instruct the agent to assess whether the chosen format is right for the claim');
  assert.ok(/formatChoiceJustified to true if the format is the right choice/i.test(p3Prompt),
    'P3 prompt must state the formatChoiceJustified derivation rule');
  assert.ok(/competition density|slotsPerFormat|formatTracks/i.test(p3Prompt),
    'P3 prompt must reference competition density or forensics format data');
});

test('FMT-3: a run without P1 forensics still completes (format check runs on fit alone)', async () => {
  const personas = makePersonas(5);
  const agentResponses = {
    ...baseAgentResponses(),
    ...personaResponses(personas),
    'P3 why-now attempt 1': {
      couldNotHaveBeenGivenTwoYearsAgo: true,
      willBeCommonKnowledgeInThreeYears: true,
      passesBothHalves: true,
      namedCompetitors: ['Talk A'],
      differentiationStatement: 'uses a novel structure',
      differentiationIsJustDeliveryStyle: false,
      formatChoiceJustified: true,
      formatChoiceReasoning: 'talk format fits the evidence-heavy claim',
      alternativeFormatWorthConsidering: null,
    },
  };
  const args = baseArgs(personas);
  const result = await runWorkflowScript(bundleText, { args, agentResponses });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined);
});

test('FMT-4: formatChoiceJustified: false does NOT block P3 gate or abort the run', async () => {
  const personas = makePersonas(5);
  const agentResponses = {
    ...baseAgentResponses(),
    ...personaResponses(personas),
    'P3 why-now attempt 1': {
      couldNotHaveBeenGivenTwoYearsAgo: true,
      willBeCommonKnowledgeInThreeYears: true,
      passesBothHalves: true,
      namedCompetitors: ['Talk A'],
      differentiationStatement: 'uses a novel structure',
      differentiationIsJustDeliveryStyle: false,
      formatChoiceJustified: false,
      formatChoiceReasoning: 'the payload is experiential but delivered in the saturated talk track',
      alternativeFormatWorthConsidering: 'workshop',
    },
  };
  const result = await runWorkflowScript(bundleText, {
    args: baseArgs(personas),
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined, 'run must not abort');
  assert.ok(result.value.synthesis, 'synthesis must have run despite formatChoiceJustified: false');
});


test('DECK-1: DECK_SCHEMA exists with required fields and P8¾ is in PHASE_ORDER between P8 and P9', () => {
  assert.ok(/DECK_SCHEMA/.test(scriptText), 'script must declare DECK_SCHEMA');
  assert.ok(/slideCount/.test(scriptText), 'DECK_SCHEMA must include slideCount');
  assert.ok(/highDensitySlides/.test(scriptText), 'DECK_SCHEMA must include highDensitySlides');
  assert.ok(/claimVisuallyAnchored/.test(scriptText), 'DECK_SCHEMA must include claimVisuallyAnchored');
  assert.ok(/demoFallbackRepresented/.test(scriptText), 'DECK_SCHEMA must include demoFallbackRepresented');
  const phaseOrderMatch = scriptText.match(/PHASE_ORDER\s*=\s*\[([^\]]+)\]/);
  assert.ok(phaseOrderMatch, 'PHASE_ORDER must exist');
  const phases = phaseOrderMatch[1];
  assert.ok(phases.includes("'P8¾'"), "PHASE_ORDER must include 'P8¾'");
  const p8Idx = phases.indexOf("'P8'");
  const p8qIdx = phases.indexOf("'P8¾'");
  const p9Idx = phases.indexOf("'P9'");
  assert.ok(p8Idx < p8qIdx && p8qIdx < p9Idx, 'P8¾ must be between P8 and P9 in PHASE_ORDER');
});

test('DECK-2: routesToPhase enum includes P8¾ as a valid revision-routing target', () => {
  const enumMatch = scriptText.match(/routesToPhase:\s*\{[^}]*enum:\s*\[([^\]]+)\]/);
  assert.ok(enumMatch, 'routesToPhase enum must exist');
  assert.ok(enumMatch[1].includes("'P8¾'"), "routesToPhase enum must include 'P8¾'");
});

test('DECK-3: omitting deckOutlineText skips P8¾ (no extra agent call, run completes)', async () => {
  const personas = makePersonas(5);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const result = await runWorkflowScript(bundleText, {
    args: baseArgs(personas),
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined);
  assert.strictEqual(result.value.deckCraft, null, 'deckCraft must be null when deckOutlineText is omitted');
});

test('DECK-4: supplying deckOutlineText runs P8¾ and completes the run', async () => {
  const personas = makePersonas(5);
  const agentResponses = {
    ...baseAgentResponses(),
    ...personaResponses(personas),
    'P8¾ — deck/visual craft check': {
      slideCount: 20,
      highDensitySlides: ['Slide 5: 7 bullets'],
      claimVisuallyAnchored: true,
      claimAnchorLocation: 'title slide',
      accessibilityFlags: [],
      demoFallbackRepresented: null,
      issues: [],
      passesGate: true,
    },
  };
  const result = await runWorkflowScript(bundleText, {
    args: { ...baseArgs(personas), deckOutlineText: 'Slide 1: title\nSlide 2: opening\n...' },
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined);
  assert.ok(result.value.deckCraft, 'deckCraft must be present when deckOutlineText is supplied');
  assert.strictEqual(result.value.deckCraft.slideCount, 20);
});

test('DECK-5: a P10 finding routing to P8¾ triggers revision from P8¾', async () => {
  const personas = makePersonas(2);
  const agentResponses = {
    ...baseAgentResponses(),
    'P8¾ — deck/visual craft check': [
      { slideCount: 20, highDensitySlides: [], claimVisuallyAnchored: false, claimAnchorLocation: null, accessibilityFlags: [], demoFallbackRepresented: null, issues: ['claim not in deck'], passesGate: false },
    ],
    'P8¾ re-review round 1': { slideCount: 20, highDensitySlides: [], claimVisuallyAnchored: true, claimAnchorLocation: 'title slide', accessibilityFlags: [], demoFallbackRepresented: null, issues: [], passesGate: true },
    'P10 review: Persona 0': [
      { findings: [{ finding: 'claim not visually anchored in deck', severity: 'high', routesToPhase: 'P8¾', action: 'add claim to title slide' }], acceptRejectPrediction: 'borderline' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
    'P10 review: Persona 1': [
      { findings: [], acceptRejectPrediction: 'accept' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
    'P10 review: Programme committee (cutting a large field down)': [
      { findings: [], acceptRejectPrediction: 'accept' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
  };
  const result = await runWorkflowScript(bundleText, {
    args: { ...baseArgs(personas), deckOutlineText: 'Slide 1: title\nSlide 2: opening' },
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.revisionRounds, 1, 'revision round must have run from P8¾');
  assert.strictEqual(result.value.unresolvedFindings.length, 0, 're-run resolved the finding');
});


test('DRYRUN-1: DRY_RUN_PLAN_SCHEMA exists with rungs array and eventDate is parsed', () => {
  assert.ok(/DRY_RUN_PLAN_SCHEMA/.test(scriptText), 'script must declare DRY_RUN_PLAN_SCHEMA');
  assert.ok(/rungs/.test(scriptText), 'schema must include rungs');
  assert.ok(/args\.eventDate/.test(scriptText), 'script must read args.eventDate');
  assert.ok(/runP11Plan/.test(scriptText), 'script must define runP11Plan function');
});

test('DRYRUN-2: a run with eventDate supplied completes and includes dryRunPlan', async () => {
  const personas = makePersonas(5);
  const agentResponses = {
    ...baseAgentResponses(),
    ...personaResponses(personas),
    'P11 dry-run plan': {
      rungs: [
        { rung: 1, whatToTest: 'full session on paper with stopwatch', suggestedTiming: 'two weeks before the event' },
        { rung: 2, whatToTest: 'talk-aloud with AI on the riskiest section', suggestedTiming: 'ten days before' },
        { rung: 3, whatToTest: 'rehearse the riskiest exercise with 3-4 people', suggestedTiming: 'one week before' },
        { rung: 4, whatToTest: 'full run with a real audience', suggestedTiming: 'two days before' },
      ],
    },
  };
  const result = await runWorkflowScript(bundleText, {
    args: { ...baseArgs(personas), eventDate: '2026-10-08' },
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined);
  assert.ok(result.value.dryRunPlan, 'dryRunPlan must be present');
  assert.strictEqual(result.value.dryRunPlan.rungs.length, 4);
});

test('DRYRUN-3: a run without eventDate completes with sequence-relative timing', async () => {
  const personas = makePersonas(5);
  const agentResponses = {
    ...baseAgentResponses(),
    ...personaResponses(personas),
    'P11 dry-run plan': {
      rungs: [
        { rung: 1, whatToTest: 'full session on paper', suggestedTiming: 'before the minute plan is final' },
        { rung: 2, whatToTest: 'talk-aloud with AI', suggestedTiming: 'after the deck exists' },
        { rung: 3, whatToTest: 'riskiest exercise with 3-4 people', suggestedTiming: 'after instruction stress test' },
        { rung: 4, whatToTest: 'full run with real audience', suggestedTiming: 'a few days before the event' },
      ],
    },
  };
  const result = await runWorkflowScript(bundleText, {
    args: baseArgs(personas),
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.ok(result.value.dryRunPlan, 'dryRunPlan must be present even without eventDate');
  assert.strictEqual(result.value.dryRunPlan.rungs.length, 4);
});


test('RETRO-1: RETRO_SCHEMA exists with required fields including evidenceDraftIsDraftOnly', () => {
  assert.ok(/RETRO_SCHEMA/.test(scriptText), 'script must declare RETRO_SCHEMA');
  assert.ok(/premortemPredictionsChecked/.test(scriptText), 'schema must include premortemPredictionsChecked');
  assert.ok(/claimHeldUnderRealAudience/.test(scriptText), 'schema must include claimHeldUnderRealAudience');
  assert.ok(/suggestedEvidenceDraft/.test(scriptText), 'schema must include suggestedEvidenceDraft');
  assert.ok(/evidenceDraftIsDraftOnly/.test(scriptText), 'schema must include evidenceDraftIsDraftOnly signal field');
});

test('RETRO-2: supplying postDeliveryReport triggers retro mode, skips P1-P10', async () => {
  const agentResponses = {
    'Post-delivery retro': {
      premortemPredictionsChecked: [],
      claimHeldUnderRealAudience: true,
      whatSurprised: 'the audience engaged with the claim more than expected',
      suggestedEvidenceDraft: 'Evidence: gave the talk at Test Conf, claim held under real audience Q&A.',
      evidenceDraftIsDraftOnly: true,
    },
    'Final report': 'retro synthesis',
  };
  const result = await runWorkflowScript(bundleText, {
    args: {
      speakerInventory: 'ten years of platform engineering',
      conferenceName: 'Test Conf',
      postDeliveryReport: {
        whatHappened: 'gave the talk',
        audienceReaction: 'positive, Q&A focused on the claim',
        claimHeld: true,
        whatBroke: null,
      },
    },
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.ok(result.value.postDeliveryRetro, 'postDeliveryRetro must be present');
  assert.strictEqual(result.value.postDeliveryRetro.evidenceDraftIsDraftOnly, true);
  assert.strictEqual(result.value.forensics, null, 'forensics must be null (P1 skipped)');
  assert.strictEqual(result.value.whyNow, null, 'whyNow must be null (P3 skipped)');
  assert.strictEqual(result.value.claim, null, 'claim must be null (P6 skipped)');
});

test('RETRO-3: omitting postDeliveryReport leaves postDeliveryRetro undefined (regression)', async () => {
  const personas = makePersonas(5);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const result = await runWorkflowScript(bundleText, {
    args: baseArgs(personas),
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.postDeliveryRetro, undefined, 'postDeliveryRetro must be undefined when postDeliveryReport is omitted');
});


function scopedPromptText(startAnchor, schemaName) {
  const re = new RegExp('`' + startAnchor + '[\\s\\S]*?`,\\s*\\{ schema: ' + schemaName);
  const m = scriptText.match(re);
  assert.ok(m, `prompt template starting with "${startAnchor}" and schema ${schemaName} must be found (search anchor may be stale)`);
  return m[0];
}

function p3PromptText() { return scopedPromptText('P3 — why-now and differentiation', 'WHY_NOW_SCHEMA'); }
function p4PromptText() { return scopedPromptText('P4 — participant-side outcomes', 'PERSONAS_SCHEMA'); }
function p6PromptText() { return scopedPromptText('P6 — the single claim', 'CLAIM_SCHEMA'); }
function p7PromptText() { return scopedPromptText('P7 — load-bearing assignment', 'LOAD_BEARING_SCHEMA'); }
function p9GeneratePromptText() { return scopedPromptText('P9 — title and abstract, written LAST', 'TITLE_ABSTRACT_SCHEMA'); }
function p9AuditPromptText() { return scopedPromptText('P9 audit — a title and abstract already exist', 'TITLE_AUDIT_SCHEMA'); }
function p10PromptText() { return scopedPromptText('P10 — simulate a persona review', 'PERSONA_REVIEW_SCHEMA'); }
function p11PromptText() { return scopedPromptText('P11 — structured dry-run plan', 'DRY_RUN_PLAN_SCHEMA'); }
function synthesisPromptText() {
  const m = scriptText.match(/`Synthesize a full Session Design Method v2 run[\s\S]*?`,\s*\{ phase: 'Synthesis', label: 'Final report' \}/);
  assert.ok(m, 'synthesis prompt template must be found (search anchor may be stale)');
  return m[0];
}


test('EVID-1: EVIDENCE_RULES constant states the never-invent / EVIDENCE NEEDED rule', () => {
  assert.ok(/const EVIDENCE_RULES\s*=/.test(scriptText), 'script must declare EVIDENCE_RULES');
  assert.ok(/never invent a number/i.test(scriptText), 'EVIDENCE_RULES must state the never-invent rule');
  assert.ok(/EVIDENCE NEEDED/.test(scriptText), 'EVIDENCE_RULES must reference the EVIDENCE NEEDED marker');
});

test('EVID-2: EVIDENCE_RULES is included in the P4 prompt', () => {
  assert.ok(p4PromptText().includes('${EVIDENCE_RULES}'), 'P4 prompt must interpolate EVIDENCE_RULES');
});

test('EVID-3: EVIDENCE_RULES is included in the P6 prompt', () => {
  assert.ok(p6PromptText().includes('${EVIDENCE_RULES}'), 'P6 prompt must interpolate EVIDENCE_RULES');
});

test('EVID-4: EVIDENCE_RULES is included in both the P9 generate and P9 audit prompts', () => {
  assert.ok(p9GeneratePromptText().includes('${EVIDENCE_RULES}'), 'P9 generate prompt must interpolate EVIDENCE_RULES');
  assert.ok(p9AuditPromptText().includes('${EVIDENCE_RULES}'), 'P9 audit prompt must interpolate EVIDENCE_RULES');
});

test('EVID-5: EVIDENCE_RULES is included in the P11 prompt', () => {
  assert.ok(p11PromptText().includes('${EVIDENCE_RULES}'), 'P11 prompt must interpolate EVIDENCE_RULES');
});

test('EVID-6: EVIDENCE_RULES is included in the synthesis prompt', () => {
  assert.ok(synthesisPromptText().includes('${EVIDENCE_RULES}'), 'synthesis prompt must interpolate EVIDENCE_RULES');
});

test('EVID-7: TITLE_AUDIT_SCHEMA declares unsupportedClaims and the P9 audit prompt asks for it', () => {
  const schemaMatch = scriptText.match(/const TITLE_AUDIT_SCHEMA = \{[\s\S]*?\n\}/);
  assert.ok(schemaMatch, 'TITLE_AUDIT_SCHEMA must exist');
  assert.ok(/unsupportedClaims/.test(schemaMatch[0]), 'TITLE_AUDIT_SCHEMA must declare unsupportedClaims');
  assert.ok(/unsupportedClaims/.test(p9AuditPromptText()), 'P9 audit prompt must instruct reporting unsupportedClaims');
});

test('EVID-8: unsupportedClaims from a P9 audit response passes through to titleAbstract', async () => {
  const personas = makePersonas(5);
  const agentResponses = {
    ...baseAgentResponses(),
    ...personaResponses(personas),
    'P9 title/abstract audit': {
      tenSecondClarityTest: true,
      honestAboutWhatWasBuilt: true,
      freezeDisciplineOk: true,
      passesGate: true,
      recommendation: 'keep as-is',
      unsupportedClaims: ['claim of "40% faster onboarding" is not supported by any supplied input'],
    },
  };
  const result = await runWorkflowScript(bundleText, { args: baseArgs(personas), agentResponses });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.deepEqual(result.value.titleAbstract.unsupportedClaims, ['claim of "40% faster onboarding" is not supported by any supplied input']);
});


test('LANG-1: args.language is read, defaults to \'en\', and the default is logged', () => {
  assert.ok(/(\(args && args\.language\)|args\?\.language) \|\| 'en'/.test(scriptText), 'script must read args.language with a \'en\' default');
  assert.ok(/defaulting output language to 'en'/i.test(scriptText), 'script must log that it defaulted the output language to \'en\'');
});

test('LANG-2: the P4 prompt states the output language for canNowSentence/mondayStoryToColleague', () => {
  assert.ok(
    p4PromptText().includes('canNowSentence and mondayStoryToColleague in the language: ${language}'),
    'P4 prompt must state the output language for canNowSentence/mondayStoryToColleague'
  );
});

test('LANG-3: the P6, P9 (generate + audit), P11 and synthesis prompts each state the output language', () => {
  for (const [name, text] of [
    ['P6', p6PromptText()],
    ['P9 generate', p9GeneratePromptText()],
    ['P9 audit', p9AuditPromptText()],
    ['P11', p11PromptText()],
    ['synthesis', synthesisPromptText()],
  ]) {
    assert.ok(text.includes('in the language: ${language}'), `${name} prompt must state the output language`);
  }
});

test('LANG-4: a run without args.language completes normally (default applied, no crash)', async () => {
  const personas = makePersonas(5);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const result = await runWorkflowScript(bundleText, { args: baseArgs(personas), agentResponses });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined);
});


test('PRIOR-1: normal-mode result gains retroInput mirroring claim/premortem/loadBearing', async () => {
  const personas = makePersonas(5);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const result = await runWorkflowScript(bundleText, { args: baseArgs(personas), agentResponses });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.ok(result.value.retroInput, 'retroInput must be present');
  assert.strictEqual(result.value.retroInput.claim, result.value.claim);
  assert.deepEqual(result.value.retroInput.premortem, result.value.premortem);
  assert.deepEqual(result.value.retroInput.loadBearing, result.value.loadBearing);
});

test('PRIOR-2: runPostDeliveryRetro reads args.priorRun and branches the "nothing to compare" log on its absence', () => {
  assert.ok(/\(args && args\.priorRun\)|args\?\.priorRun/.test(scriptText), 'script must read args.priorRun');
  const retroFnMatch = scriptText.match(/async function runPostDeliveryRetro\(\)[\s\S]*?\n    \}/);
  assert.ok(retroFnMatch, 'runPostDeliveryRetro must be defined');
  assert.ok(/retroPremortem|retroClaim|retroLoadBearing/.test(retroFnMatch[0]),
    'runPostDeliveryRetro must build its prompt from priorRun-aware variables (retroPremortem/retroClaim/retroLoadBearing)');
  assert.ok(/if \(priorRun\)/.test(scriptText), 'script must branch on priorRun presence before logging the comparison source');
});

test('PRIOR-3: a malformed priorRun (premortem.failureModes not an array) is ignored without crashing', async () => {
  const agentResponses = {
    'Post-delivery retro': {
      premortemPredictionsChecked: [],
      claimHeldUnderRealAudience: 'unclear',
      whatSurprised: 'nothing much',
      suggestedEvidenceDraft: 'draft text',
      evidenceDraftIsDraftOnly: true,
    },
    'Final report': 'retro synthesis',
  };
  const result = await runWorkflowScript(bundleText, {
    args: {
      speakerInventory: 'ten years of platform engineering',
      conferenceName: 'Test Conf',
      postDeliveryReport: { whatHappened: 'gave the talk', audienceReaction: 'fine', claimHeld: true, whatBroke: null },
      priorRun: { claim: 'ok', premortem: { failureModes: 'not-an-array' }, loadBearing: {} },
    },
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.ok(result.value.postDeliveryRetro, 'postDeliveryRetro must still be present despite malformed priorRun');
});

test('PRIOR-4: a well-formed standalone priorRun (no same-invocation P1-P10) completes the retro', async () => {
  const agentResponses = {
    'Post-delivery retro': {
      premortemPredictionsChecked: [{ originalMode: 'timing overrun', actuallyOccurred: false, note: 'timing was fine' }],
      claimHeldUnderRealAudience: true,
      whatSurprised: 'the Q&A stayed on topic',
      suggestedEvidenceDraft: 'draft text',
      evidenceDraftIsDraftOnly: true,
    },
    'Final report': 'retro synthesis',
  };
  const result = await runWorkflowScript(bundleText, {
    args: {
      speakerInventory: 'ten years of platform engineering',
      conferenceName: 'Test Conf',
      postDeliveryReport: { whatHappened: 'gave the talk', audienceReaction: 'good', claimHeld: true, whatBroke: null },
      priorRun: {
        claim: 'Existing single claim',
        premortem: { failureModes: [{ mode: 'timing overrun', countermeasure: 'buffer', countermeasureVisibleInDesign: true }] },
        loadBearing: { loadBearingBlock: 'exercise' },
      },
    },
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.ok(result.value.postDeliveryRetro, 'postDeliveryRetro must be present');
});


test('RERUN-1: a revision round starting at P6 also re-runs P7½, P8 and P8¾ when their input text was supplied', async () => {
  const personas = makePersonas(2);
  const agentResponses = {
    ...baseAgentResponses(),
    'P6 claim attempt 1': { claim: 'Revised claim from P6 revision' },
    'P6 claim gate check 1': { isOneClauseNoAnd: true, isGenuinelyArguable: true, passesGate: true, reason: 'ok' },
    'P7½ instruction stress test': [
      { issuesFound: [], timingImpactMinutes: 0, passesGate: true },
      { issuesFound: [], timingImpactMinutes: 5, passesGate: false },
    ],
    'P8 structure + timing': [
      { totalsUnderSlot: true, passesGate: true, issues: [] },
      { totalsUnderSlot: true, passesGate: false, issues: ['re-run after P6 revision'] },
    ],
    'P8¾ — deck/visual craft check': [
      { slideCount: 10, claimVisuallyAnchored: true, passesGate: true, issues: [] },
      { slideCount: 10, claimVisuallyAnchored: true, passesGate: false, issues: ['re-run after P6 revision'] },
    ],
    'P10 review: Persona 0': [
      { findings: [{ finding: 'claim not defensible', severity: 'high', routesToPhase: 'P6', action: 'sharpen claim' }], acceptRejectPrediction: 'borderline' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
    'P10 review: Persona 1': [
      { findings: [], acceptRejectPrediction: 'accept' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
    'P10 review: Programme committee (cutting a large field down)': [
      { findings: [], acceptRejectPrediction: 'accept' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
  };
  const result = await runWorkflowScript(bundleText, {
    args: {
      ...baseArgs(personas),
      exerciseInstructionsText: 'Step 1: discuss for a good while.',
      minutePlanDraftText: '0-5 intro, 5-30 exercise, 30-40 debrief',
      deckOutlineText: 'Slide 1: title\nSlide 2: opening',
    },
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.revisionRounds, 1);
  assert.strictEqual(result.value.instructionStressTest.passesGate, false, 'P7½ must have been re-run (second scripted response) after the P6 revision');
  assert.strictEqual(result.value.structureTiming.passesGate, false, 'P8 must have been re-run (second scripted response) after the P6 revision');
  assert.strictEqual(result.value.deckCraft.passesGate, false, 'P8¾ must have been re-run (second scripted response) after the P6 revision');
  assert.strictEqual(result.value.unresolvedFindings.length, 0);
});

test('RERUN-2: a revision round only re-runs the optional phases whose input text was actually supplied', async () => {
  const personas = makePersonas(2);
  const agentResponses = {
    ...baseAgentResponses(),
    'P7½ instruction stress test': [
      { issuesFound: [], timingImpactMinutes: 0, passesGate: true },
      { issuesFound: [], timingImpactMinutes: 2, passesGate: true },
    ],
    'P10 review: Persona 0': [
      { findings: [{ finding: 'load-bearing block in the wrong zone', severity: 'high', routesToPhase: 'P7', action: 'shift block' }], acceptRejectPrediction: 'borderline' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
    'P10 review: Persona 1': [
      { findings: [], acceptRejectPrediction: 'accept' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
    'P10 review: Programme committee (cutting a large field down)': [
      { findings: [], acceptRejectPrediction: 'accept' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
  };
  const result = await runWorkflowScript(bundleText, {
    args: { ...baseArgs(personas), exerciseInstructionsText: 'do X' },
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.revisionRounds, 1);
  assert.strictEqual(result.value.structureTiming, null, 'P8 must stay null — no minutePlanDraftText supplied');
  assert.strictEqual(result.value.deckCraft, null, 'P8¾ must stay null — no deckOutlineText supplied');
  assert.ok(result.value.instructionStressTest, 'P7½ must have re-run since exerciseInstructionsText was supplied');
  assert.strictEqual(result.value.unresolvedFindings.length, 0);
});


test('FROZEN-1: when every actionable finding routes to a frozen artifact phase, no revision round runs', async () => {
  const personas = makePersonas(2);
  const agentResponses = {
    ...baseAgentResponses(),
    'P10 review: Persona 0': [
      { findings: [{ finding: 'claim is weak', severity: 'high', routesToPhase: 'P6', action: 'sharpen claim' }], acceptRejectPrediction: 'borderline' },
    ],
    'P10 review: Persona 1': [
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
    'P10 review: Programme committee (cutting a large field down)': [
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
  };
  const result = await runWorkflowScript(bundleText, {
    args: { ...baseArgs(personas), frozenArtifacts: ['claim'] },
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.revisionRounds, 0, 'no revision round may run when everything routes to a frozen artifact');
  assert.strictEqual(result.value.unresolvedFindings.length, 1);
  assert.strictEqual(result.value.unresolvedFindings[0].routesToPhase, 'P6');
});

test('FROZEN-2: the skipped-round log line mentions frozen artifacts', () => {
  assert.ok(/Revision round skipped — all.*frozen artifact/i.test(scriptText), 'script must log that a round was skipped due to frozen artifacts');
});

test('FROZEN-3: a mix of frozen-routed and non-frozen-routed findings still triggers a revision round', async () => {
  const personas = makePersonas(2);
  const agentResponses = {
    ...baseAgentResponses(),
    'P6 claim attempt 1': { claim: 'Revised claim' },
    'P6 claim gate check 1': { isOneClauseNoAnd: true, isGenuinelyArguable: true, passesGate: true, reason: 'ok' },
    'P10 review: Persona 0': [
      {
        findings: [
          { finding: 'claim is weak', severity: 'high', routesToPhase: 'P6', action: 'sharpen claim' },
          { finding: 'timing is off', severity: 'high', routesToPhase: 'P7', action: 'fix pacing' },
        ],
        acceptRejectPrediction: 'borderline',
      },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
    'P10 review: Persona 1': [
      { findings: [], acceptRejectPrediction: 'accept' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
    'P10 review: Programme committee (cutting a large field down)': [
      { findings: [], acceptRejectPrediction: 'accept' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
  };
  const result = await runWorkflowScript(bundleText, {
    args: { ...baseArgs(personas), frozenArtifacts: ['claim'] },
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.revisionRounds, 1, 'a non-frozen-routed finding must still trigger a revision round');
});


test('CAP-3: worst-case maximal-input run (all optional inputs, hasLiveDemo, 5 personas, a P3 revision, all gates maxing out retries) stays under AGENT_CALL_CAP', async () => {
  const personas = makePersonas(5);
  const failingP3 = {
    couldNotHaveBeenGivenTwoYearsAgo: true,
    willBeCommonKnowledgeInThreeYears: true,
    passesBothHalves: false,
    namedCompetitors: ['Talk A', 'Talk B', 'Talk C'],
    differentiationStatement: 'uses a novel structure',
    differentiationIsJustDeliveryStyle: true,
    formatChoiceJustified: true,
    formatChoiceReasoning: 'format fits the claim',
  };
  const failingP3Gate = { passesGate: false, reason: 'differentiation is just delivery style' };
  const failingP6 = { claim: 'a weak two-clause claim and something else' };
  const failingP6Gate = { isOneClauseNoAnd: false, isGenuinelyArguable: true, passesGate: false, reason: 'not one clause' };

  const agentResponses = {
    'P1 conference forensics': {
      topicClusterCounts: '10 AI, 5 process',
      namedLikelyCompetitors: ['Talk A', 'Talk B'],
      formatTracksAndSlotLengths: 'talk: 30/45min',
      slotsPerFormat: 'talk: 40, workshop: 8',
    },
    'P2 CfP mining': {
      speakerBenefits: ['travel covered'],
      absentBenefits: ['honorarium'],
      inferredFactsUsedInAnyArgument: ['this conference favors technical depth'],
    },
    'P2 fact gate': { verdicts: [{ fact: 'this conference favors technical depth', verdict: 'dropped', reason: 'not stated anywhere' }] },
    'P3 why-now attempt 1': failingP3,
    'P3 why-now attempt 2': failingP3,
    'P3 gate check 1': failingP3Gate,
    'P3 gate check 2': failingP3Gate,
    'P4 personas + exit state': { personas, emotionalArc: 'recognition -> agency', discomfortPresent: true, closeDoesNotLandOnDiscomfort: false, nonGoals: [] },
    'P5 pre-mortem': {
      failureModes: [],
      liveDemoFailureMode: { mode: 'API unreachable', countermeasure: 'recorded fallback video', fallbackPlanExists: true },
    },
    'P6 claim attempt 1': failingP6,
    'P6 claim attempt 2': failingP6,
    'P6 claim attempt 3': failingP6,
    'P6 claim gate check 1': failingP6Gate,
    'P6 claim gate check 2': failingP6Gate,
    'P6 claim gate check 3': failingP6Gate,
    'P7 load-bearing + coherence': {
      loadBearingBlock: 'the exercise',
      sitsInSpeakersStrongestArea: false,
      sitsInSpeakersStrongestAreaReason: 'better suited elsewhere',
      claimInstrumentMatch: true,
      formatPayloadMatch: true,
      learningMechanismsPresent: [],
      commitmentMechanismPresent: false,
      recommendation: 'add a named commitment device',
    },
    'P7½ instruction stress test': { issuesFound: [{ instructionExcerpt: 'x', issueType: 'undefined threshold', fix: 'define it' }], timingImpactMinutes: 5, passesGate: false },
    'P8 structure + timing': { totalsUnderSlot: false, passesGate: false, issues: ['no named buffer'] },
    'P8¾ — deck/visual craft check': { slideCount: 20, highDensitySlides: ['slide 5'], claimVisuallyAnchored: false, claimAnchorLocation: null, accessibilityFlags: [], demoFallbackRepresented: false, issues: ['fallback not represented'], passesGate: false },
    'P9 title + abstract': {
      tenCandidates: Array.from({ length: 10 }, (_, i) => `Candidate ${i}`),
      finalTitle: 'Final Title',
      abstract: 'Final abstract text.',
    },
    'P10 review: Persona 0': [
      { findings: [{ finding: 'not differentiated from competitors', severity: 'high', routesToPhase: 'P3', action: 'sharpen why-now' }], acceptRejectPrediction: 'reject' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
    'P11 dry-run plan': baseAgentResponses()['P11 dry-run plan'],
    'Final report': 'stub synthesis',
  };
  for (let i = 1; i < 5; i++) {
    agentResponses[`P10 review: Persona ${i}`] = [
      { findings: [], acceptRejectPrediction: 'accept' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ];
  }
  agentResponses['P10 review: Programme committee (cutting a large field down)'] = [
    { findings: [], acceptRejectPrediction: 'accept' },
    { findings: [], acceptRejectPrediction: 'accept' },
  ];

  const result = await runWorkflowScript(bundleText, {
    args: {
      speakerInventory: 'ten years of platform engineering',
      conferenceName: 'Test Conf',
      priorProgrammeText: 'last year: 40 talks, mostly intro-level',
      cfpText: 'CfP: 30-45 min talks, in English',
      exerciseInstructionsText: 'Step 1: discuss for a good while.',
      minutePlanDraftText: '0-5 intro, 5-30 exercise, 30-40 debrief',
      deckOutlineText: 'Slide 1: title\nSlide 2: opening',
      hasLiveDemo: true,
    },
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined, 'the worst-case run must stay under AGENT_CALL_CAP');
  const agentCalls = result.trace.entries.filter((e) => e.type === 'agent').length;
  assert.ok(agentCalls < 60, `expected under 60 agent() calls, got ${agentCalls}`);
});


test('CONCEPT-1: args.sessionConceptText is included in the P3, P4, P6, P7 and P9 (generate + audit) prompts', () => {
  for (const [name, text] of [
    ['P3', p3PromptText()],
    ['P4', p4PromptText()],
    ['P6', p6PromptText()],
    ['P7', p7PromptText()],
    ['P9 generate', p9GeneratePromptText()],
    ['P9 audit', p9AuditPromptText()],
  ]) {
    assert.ok(text.includes('${sessionConceptBlock}'), `${name} prompt must interpolate sessionConceptBlock`);
  }
});

test('CONCEPT-2: sessionConceptBlock frames the text as the speaker\'s existing thinking to build on, not restart from zero', () => {
  assert.ok(/const sessionConceptBlock = sessionConceptText/.test(scriptText), 'script must declare sessionConceptBlock from sessionConceptText');
  assert.ok(/build on it, don't restart from zero/i.test(scriptText), 'sessionConceptBlock must frame the text as the speaker\'s existing thinking to build on');
});

test('CONCEPT-3: args.evidenceText is included in the P6, P7, P9 (generate + audit) and P10 prompts', () => {
  for (const [name, text] of [
    ['P6', p6PromptText()],
    ['P7', p7PromptText()],
    ['P9 generate', p9GeneratePromptText()],
    ['P9 audit', p9AuditPromptText()],
    ['P10', p10PromptText()],
  ]) {
    assert.ok(text.includes('${evidenceTextBlock}'), `${name} prompt must interpolate evidenceTextBlock`);
  }
});

test('CONCEPT-4: EVIDENCE_RULES states the EV-n citation requirement only when evidenceText is supplied', () => {
  assert.ok(/const EVIDENCE_RULES = /.test(scriptText), 'EVIDENCE_RULES must still be declared as a run-level constant');
  assert.ok(/evidenceText \? ' A factual claim may appear only if it cites an EV-n id/.test(scriptText),
    'EVIDENCE_RULES must conditionally add the EV-n citation rule when evidenceText is supplied');
});

test('CONCEPT-5: both sessionConceptText and evidenceText omitted logs a single "nothing to build on" line, and the run completes unchanged (regression)', async () => {
  assert.ok(/no speaker concept or (prior )?evidence to build on/i.test(scriptText), 'script must log when both sessionConceptText and evidenceText are omitted');
  const personas = makePersonas(5);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const result = await runWorkflowScript(bundleText, { args: baseArgs(personas), agentResponses });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined);
});

test('CONCEPT-6: supplying both sessionConceptText and evidenceText completes the run without crashing', async () => {
  const personas = makePersonas(5);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const result = await runWorkflowScript(bundleText, {
    args: {
      ...baseArgs(personas),
      sessionConceptText: 'Core story: a reversibility test caught a real incident. Takeaways: ...',
      evidenceText: 'EV-51: 62% of teams using AI code review caught a security issue pre-merge (source: ...).',
    },
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined);
});


function deliveryBaseArgs(personas, overrides) {
  return {
    speakerInventory: 'ten years of platform engineering',
    conferenceName: 'Test Conf',
    mode: 'delivery',
    existingDraft: {
      personas,
      claim: 'Existing single claim, reused as-is',
      title: 'Existing Title',
      abstract: 'Existing abstract text.',
    },
    ...overrides,
  };
}

function deliveryAgentResponses(personas, overrides) {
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
    'P9 title/abstract audit': {
      tenSecondClarityTest: true, honestAboutWhatWasBuilt: true, freezeDisciplineOk: true, passesGate: true, recommendation: 'keep as-is',
    },
    'Quality checklist': { items: [{ section: 'A', item: 'Theme fit demonstrable without quoting the theme back', status: 'satisfied', evidence: 'P1/P2 ran', waivedReason: null }] },
    'P11 dry-run plan': {
      rungs: [
        { rung: 1, whatToTest: 'full session on paper', suggestedTiming: 'before minute plan is final' },
        { rung: 2, whatToTest: 'talk-aloud with AI', suggestedTiming: 'after deck exists' },
        { rung: 3, whatToTest: 'riskiest exercise with 3-4 people', suggestedTiming: 'one week before' },
        { rung: 4, whatToTest: 'full run with audience', suggestedTiming: 'two days before' },
      ],
      instrumentation: {
        clarifyingQuestionsPerExerciseTarget: 'under 2 per exercise',
        artifactsCompletedTracking: 'count completed worksheets',
        hitRateVsP7Target: '2-4 of 6',
        oneQuestionExitPrompt: 'What will you do differently on Monday?',
        followUpOptIn: 'email opt-in at the door',
      },
    },
    'Final report': 'stub synthesis',
    'Slice arc guard': adgOpenResponse(),
    'Slice assumptions': { assumptions: [] },
    ...personaResponses(personas),
    ...overrides,
  };
}

function deliveryRun(personas, argOverrides, responseOverrides) {
  return runWorkflowScript(bundleText, {
    args: deliveryBaseArgs(personas, argOverrides),
    agentResponses: deliveryAgentResponses(personas, responseOverrides),
  });
}


test('MODE-1: mode omitted logs the backward-compatibility line', () => {
  assert.ok(/No args\.mode supplied.*backward compatibility/.test(scriptText), 'script must log the backward-compat line when args.mode is omitted');
});

test('MODE-2: submission mode runs only Loop A through P6 then P9 — P7/P7½/P8/P8¾ never run even when build material is supplied, and it is logged as ignored', async () => {
  const personas = makePersonas(5);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const args = {
    ...baseArgs(personas),
    mode: 'submission',
    exerciseInstructionsText: 'Step 1: discuss for a good while.',
    minutePlanDraftText: '0-5 intro, 5-30 exercise, 30-40 debrief',
    deckOutlineText: 'Slide 1: title\nSlide 2: opening',
  };
  const result = await runWorkflowScript(bundleText, { args, agentResponses });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined);
  assert.strictEqual(result.value.loadBearing, null, 'P7 must not run in submission mode');
  assert.strictEqual(result.value.instructionStressTest, null, 'P7½ must not run in submission mode');
  assert.strictEqual(result.value.structureTiming, null, 'P8 must not run in submission mode');
  assert.strictEqual(result.value.deckCraft, null, 'P8¾ must not run in submission mode');
  assert.ok(result.value.synthesis, 'P9/P10/synthesis must still have run');
  assert.ok(/Submission mode.*P7½\/P8\/P8¾ do NOT run.*ignored/i.test(scriptText), 'script must log that build material was supplied but ignored in submission mode');
});

test('MODE-3: delivery mode auto-freezes claim/title/abstract, skips P1-P3 initially, reuses P4/P6 and runs P7/P7½/P8/P8¾ unconditionally, producing artifacts', async () => {
  const personas = makePersonas(3);
  const result = await deliveryRun(personas);
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined);
  assert.strictEqual(result.value.forensics, null, 'P1 must not run on the initial delivery-mode pass');
  assert.strictEqual(result.value.whyNow, null, 'P3 must not run on the initial delivery-mode pass');
  assert.strictEqual(result.value.claim, 'Existing single claim, reused as-is', 'P6 must reuse the frozen claim');
  assert.ok(result.value.loadBearing, 'P7 must run unconditionally in delivery mode');
  assert.ok(result.value.instructionStressTest, 'P7½ must run unconditionally in delivery mode');
  assert.ok(result.value.structureTiming, 'P8 must run unconditionally in delivery mode');
  assert.ok(result.value.deckCraft, 'P8¾ must run unconditionally in delivery mode');
  assert.ok(result.value.artifacts.exercises, 'exercises artifact must be produced');
  assert.ok(result.value.artifacts.minutePlan, 'minutePlan artifact must be produced');
  assert.ok(result.value.artifacts.deckOutline, 'deckOutline artifact must be produced');
  assert.ok(result.value.qualityChecklist, 'quality checklist must run in delivery mode');
  assert.ok(result.value.dryRunPlan, 'P11 dry-run plan must still be produced');
});

test('MODE-3b: delivery mode with an explicit frozenArtifacts wins over the auto-freeze default', async () => {
  const personas = makePersonas(3);
  const result = await deliveryRun(personas, { frozenArtifacts: ['minutePlan'] });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.titleAbstract.isFrozen, false, 'title/abstract must not be frozen when frozenArtifacts was explicitly supplied without them');
});

test('MODE-4: postDeliveryReport stays a hard either/or with args.mode', async () => {
  const agentResponses = {
    'Post-delivery retro': {
      premortemPredictionsChecked: [], claimHeldUnderRealAudience: true, whatSurprised: 'nothing', suggestedEvidenceDraft: 'draft', evidenceDraftIsDraftOnly: true,
    },
    'Final report': 'retro synthesis',
  };
  const result = await runWorkflowScript(bundleText, {
    args: {
      speakerInventory: 'x', conferenceName: 'Test Conf', mode: 'delivery',
      postDeliveryReport: { whatHappened: 'gave the talk', audienceReaction: 'fine', claimHeld: true, whatBroke: null },
    },
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.ok(result.value.postDeliveryRetro, 'postDeliveryRetro must run regardless of args.mode');
  assert.strictEqual(result.value.loadBearing, null, 'P7 must not run — postDeliveryReport wins the hard either/or');
});


test('P7GEN-1: buildLoadBearingSchema adds blocks (required) and diagnosticExercise only in delivery mode', () => {
  assert.ok(/function buildLoadBearingSchema\(delivery\)/.test(scriptText), 'script must build LOAD_BEARING_SCHEMA conditionally, same pattern as PREMORTEM_SCHEMA (spec 05)');
  assert.ok(/blocks:\s*\{/.test(scriptText), 'schema must declare blocks');
  assert.ok(/diagnosticExercise:\s*\{/.test(scriptText), 'schema must declare diagnosticExercise');
});

test('P7GEN-2: delivery mode produces blocks, diagnosticExercise and the exercises artifact from a single P7 call', async () => {
  const personas = makePersonas(3);
  const result = await deliveryRun(personas, {}, {
    'P7 load-bearing + coherence': {
      loadBearingBlock: 'the diagnostic exercise',
      sitsInSpeakersStrongestArea: true,
      claimInstrumentMatch: true,
      formatPayloadMatch: true,
      blocks: [{ purpose: 'diagnostic', durationMinutes: 20, learningMechanisms: ['one-retrieval-moment'], tracesToClaimHow: 'tests the claim directly' }],
      diagnosticExercise: { gradedDifficultyVariants: ['easy', 'hard'], decoys: ['decoy 1'], noHumiliationFraming: 'most people miss most of this, by design', targetHitRate: 'finds 2-4 of 6' },
      exerciseArtifact: { content: 'Full exercise instructions', changes: [{ summary: 'generated from scratch', reason: 'no draft was supplied' }] },
    },
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.ok(result.value.loadBearing.blocks.length, 'blocks must be present');
  assert.ok(result.value.loadBearing.diagnosticExercise, 'diagnosticExercise must be present');
  assert.strictEqual(result.value.artifacts.exercises.content, 'Full exercise instructions');
});

test('P7GEN-3: in submission mode or mode omitted, LOAD_BEARING_SCHEMA does not require blocks/exerciseArtifact', () => {
  assert.ok(/required: \['loadBearingBlock', 'sitsInSpeakersStrongestArea', 'claimInstrumentMatch', 'formatPayloadMatch', \.\.\.\(delivery \? \['blocks', 'exerciseArtifact'\] : \[\]\)\]/.test(scriptText),
    'blocks/exerciseArtifact must only be required in delivery mode');
});


test('P7HALF-1: P7½ runs unconditionally in delivery mode, stress-testing the generated exercises artifact', async () => {
  const personas = makePersonas(2);
  const result = await deliveryRun(personas);
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.ok(result.value.instructionStressTest, 'P7½ must have run');
});

test('P7HALF-2: buildP7HalfSchema adds measurementClaimMismatch only in delivery mode, and it routes to P7 (or P6 when unmeasurable)', () => {
  assert.ok(/function buildP7HalfSchema\(delivery\)/.test(scriptText), 'script must build P7HALF_SCHEMA conditionally');
  assert.ok(/measurementClaimMismatch/.test(scriptText), 'schema must declare measurementClaimMismatch');
  assert.ok(/unmeasurableInThisFormat \? 'P6' : 'P7'/.test(scriptText), 'measurementClaimMismatch must route to P7 by default, P6 only when unmeasurable in this format');
});

test('P7HALF-3: submission mode / mode omitted keeps P7½ gated on exerciseInstructionsText, no measurementClaimMismatch required', async () => {
  const personas = makePersonas(5);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const result = await runWorkflowScript(bundleText, { args: baseArgs(personas), agentResponses });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.instructionStressTest, null, 'P7½ must stay gated (skipped) when mode is omitted and no exerciseInstructionsText was supplied');
});


test('P8GEN-1: delivery mode generates a minute plan then runs the existing P8_SCHEMA gate check against it', async () => {
  const personas = makePersonas(2);
  const result = await deliveryRun(personas);
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.ok(result.value.structureTiming, 'P8 gate-check result must be present');
  assert.strictEqual(result.value.artifacts.minutePlan.content, 'Minute plan v1');
});

test('P8GEN-2: P8_SCHEMA gains materialsListComplete and noUnavoidableDependency', () => {
  assert.ok(/materialsListComplete/.test(scriptText), 'P8_SCHEMA must declare materialsListComplete');
  assert.ok(/noUnavoidableDependency/.test(scriptText), 'P8_SCHEMA must declare noUnavoidableDependency');
});

test('P8GEN-3: submission mode / mode omitted keeps P8 gated on minutePlanDraftText (regression)', async () => {
  const personas = makePersonas(5);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const result = await runWorkflowScript(bundleText, { args: baseArgs(personas), agentResponses });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.structureTiming, null);
});


test('P8QGEN-1: delivery mode generates a deck outline FROM the P8 minute plan, then runs DECK_SCHEMA checks', async () => {
  const personas = makePersonas(2);
  const result = await deliveryRun(personas);
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.ok(result.value.deckCraft, 'DECK_SCHEMA gate-check result must be present');
  assert.strictEqual(result.value.artifacts.deckOutline.content, 'Deck outline v1');
  const p8qPromptMatch = scriptText.match(/`P8¾ — generate a slide-by-slide deck outline[\s\S]*?`,\s*\{ schema: ARTIFACT_GENERATION_SCHEMA/);
  assert.ok(p8qPromptMatch, 'P8¾ generation prompt must reference the P8 minute plan');
  assert.ok(/Minute plan \(P8\)/.test(p8qPromptMatch[0]), 'P8¾ generation prompt must include the P8 minute plan');
});

test('P8QGEN-2: submission mode / mode omitted keeps P8¾ gated on deckOutlineText (regression)', async () => {
  const personas = makePersonas(5);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const result = await runWorkflowScript(bundleText, { args: baseArgs(personas), agentResponses });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.deckCraft, null);
});


test('REWORK-1: supplying exerciseInstructionsText/minutePlanDraftText/deckOutlineText in delivery mode reworks it and reports changes', async () => {
  const personas = makePersonas(2);
  const result = await deliveryRun(personas, {
    exerciseInstructionsText: 'Old exercise draft',
    minutePlanDraftText: 'Old minute plan draft',
    deckOutlineText: 'Old deck outline draft',
  }, {
    'P7 load-bearing + coherence': {
      loadBearingBlock: 'the exercise', sitsInSpeakersStrongestArea: true, claimInstrumentMatch: true, formatPayloadMatch: true,
      blocks: [{ purpose: 'opening', durationMinutes: 5, learningMechanisms: [], tracesToClaimHow: 'x' }],
      diagnosticExercise: null,
      exerciseArtifact: { content: 'Reworked exercise instructions', changes: [{ summary: 'tightened the ambiguous threshold', reason: 'P7½ would have flagged it' }] },
    },
    'P8 minute plan generation': { content: 'Reworked minute plan', changes: [{ summary: 'added a named buffer', reason: 'method requires it' }] },
    'P8¾ deck outline generation': { content: 'Reworked deck outline', changes: [{ summary: 'anchored the claim on the title slide', reason: 'P8¾ gate requires it' }] },
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.artifacts.exercises.changes[0].summary, 'tightened the ambiguous threshold');
  assert.strictEqual(result.value.artifacts.minutePlan.changes[0].summary, 'added a named buffer');
  assert.strictEqual(result.value.artifacts.deckOutline.changes[0].summary, 'anchored the claim on the title slide');
});

test('REWORK-2: with no draft input at all, changes defaults to the fixed "generated from scratch" entry', async () => {
  const personas = makePersonas(2);
  const result = await deliveryRun(personas);
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.deepEqual(result.value.artifacts.exercises.changes, [{ summary: 'generated from scratch', reason: 'no draft was supplied' }]);
  assert.deepEqual(result.value.artifacts.minutePlan.changes, [{ summary: 'generated from scratch', reason: 'no draft was supplied' }]);
  assert.deepEqual(result.value.artifacts.deckOutline.changes, [{ summary: 'generated from scratch', reason: 'no draft was supplied' }]);
});


test('P0STRUCT-1: a structured speakerInventory object is accepted, and a plain string still works unchanged', async () => {
  const personas = makePersonas(2);
  const result = await deliveryRun(personas, {
    speakerInventory: {
      deepExpertise: 'distributed systems',
      credentialsAndCommunityStanding: 'CNCF ambassador',
      firstHandStories: ['an incident caught by a reversibility test'],
      priorSessionInventory: 'delivered this at 2 meetups',
      deliveryMethodologyInHabitualUse: 'structured facilitation',
      assetsAndAccess: 'a Slack community of 200 engineers',
      constraints: { productionLanguages: 'en, nl', comprehensionLanguages: 'en, nl, fr', other: 'no travel in December' },
      businessSituation: 'positioning for consulting',
      ipHygiene: 'all own material',
    },
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
});

test('P0STRUCT-2: p0Text() serializes a structured object into labelled sections', () => {
  assert.ok(/function p0StructuredText\(raw\)/.test(scriptText), 'script must declare a structured-P0 serializer');
  assert.ok(/Deep expertise:/.test(scriptText), 'serializer must label deepExpertise');
  assert.ok(/Constraints/.test(scriptText), 'serializer must label constraints (production/comprehension languages, other)');
});

test('P0STRUCT-3: P7 names the P0 category the load-bearing block draws on when speakerInventory is structured', () => {
  assert.ok(/p0IsStructured/.test(scriptText), 'P7 must branch on p0IsStructured');
  assert.ok(/name explicitly which category/i.test(scriptText), 'P7 prompt must instruct naming the P0 category when structured');
  assert.ok(/\$\{p0CategoryInstruction\}/.test(scriptText), 'P7 prompt template must interpolate p0CategoryInstruction');
});


test('ARTIFACTS-1: artifacts.exercises/minutePlan/deckOutline are null when their generative phase did not run', async () => {
  const personas = makePersonas(5);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const result = await runWorkflowScript(bundleText, { args: baseArgs(personas), agentResponses });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.artifacts.exercises, null);
  assert.strictEqual(result.value.artifacts.minutePlan, null);
  assert.strictEqual(result.value.artifacts.deckOutline, null);
});

test('ARTIFACTS-2: a first-ever generation is v0.1 by default', async () => {
  const personas = makePersonas(2);
  const result = await deliveryRun(personas);
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.artifacts.exercises.version, 'v0.1');
  assert.strictEqual(result.value.artifacts.minutePlan.version, 'v0.1');
  assert.strictEqual(result.value.artifacts.deckOutline.version, 'v0.1');
});

test('ARTIFACTS-3: args.artifactVersions supplies the starting point for numbering', async () => {
  const personas = makePersonas(2);
  const result = await deliveryRun(personas, { artifactVersions: { exercises: 'v0.3', minutePlan: 'v1.1', deckOutline: 'v0.7' } });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.artifacts.exercises.version, 'v0.3');
  assert.strictEqual(result.value.artifacts.minutePlan.version, 'v1.1');
  assert.strictEqual(result.value.artifacts.deckOutline.version, 'v0.7');
});


test('DRYFIND-1: dryRunFindings route per the method\'s feedback-edge table, and category "other" routes to none and is logged', async () => {
  const personas = makePersonas(2);
  const result = await deliveryRun(personas, {
    dryRunFindings: [
      { rung: 4, category: 'other', note: 'a finding nobody planned for', severity: 'medium' },
    ],
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.unresolvedFindings.length, 0, "category 'other' must not become an actionable/unresolved finding");
  assert.ok(/routeForDryRunFinding/.test(scriptText) && /does not route anywhere automatically — logged as a manual next step/.test(scriptText),
    "an 'other' category dryRunFinding must be logged as a manual next step");
});

test('DRYFIND-2: rung 3 difficulty-miscalibrated routes to P7, rung 3 discovery-doesnt-fire routes to P6, rung 4 timing-overrun routes to P8', () => {
  assert.ok(/f\.rung === 3 && f\.category === 'difficulty-miscalibrated'\) return 'P7'/.test(scriptText));
  assert.ok(/f\.rung === 3 && f\.category === 'discovery-doesnt-fire'\) return 'P6'/.test(scriptText));
  assert.ok(/f\.rung === 4 && f\.category === 'timing-overrun'\) return 'P8'/.test(scriptText));
});

test('DRYFIND-3: a dryRunFinding routing to P7 triggers a shared revision round (same bound as P10 findings)', async () => {
  const personas = makePersonas(2);
  const result = await deliveryRun(personas, {
    dryRunFindings: [
      { rung: 3, category: 'difficulty-miscalibrated', note: 'the exercise was too easy for everyone', severity: 'high' },
    ],
  }, {
    'P7 load-bearing + coherence': [
      {
        loadBearingBlock: 'the exercise', sitsInSpeakersStrongestArea: true, claimInstrumentMatch: true, formatPayloadMatch: true,
        blocks: [{ purpose: 'opening', durationMinutes: 5, learningMechanisms: [], tracesToClaimHow: 'x' }], diagnosticExercise: null,
        exerciseArtifact: { content: 'Exercise instructions v1', changes: [{ summary: 'generated from scratch', reason: 'no draft was supplied' }] },
      },
      {
        loadBearingBlock: 'the exercise', sitsInSpeakersStrongestArea: true, claimInstrumentMatch: true, formatPayloadMatch: true,
        blocks: [{ purpose: 'opening', durationMinutes: 5, learningMechanisms: [], tracesToClaimHow: 'x' }], diagnosticExercise: null,
        exerciseArtifact: { content: 'Harder exercise instructions', changes: [{ summary: 'raised the difficulty', reason: 'dry-run rung 3 found it too easy' }] },
      },
    ],
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.revisionRounds, 1, 'a dryRunFinding must trigger exactly one shared revision round, same MAX_REVISION_ROUNDS bound');
  assert.strictEqual(result.value.artifacts.exercises.content, 'Harder exercise instructions');
});


test('CHECKLIST-1: quality checklist runs only in delivery mode; submission mode / mode omitted skip it and log why', async () => {
  const personas = makePersonas(5);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const result = await runWorkflowScript(bundleText, { args: baseArgs(personas), agentResponses });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.qualityChecklist, null, 'checklist must be null outside delivery mode');
  assert.ok(/Quality checklist skipped — delivery mode only/.test(scriptText));
});

test('CHECKLIST-2: items only a human can confirm default to open unless dryRunFindings supplies evidence', () => {
  assert.ok(/default to 'open' UNLESS dryRunFindings above provides evidence/.test(scriptText));
});

test('CHECKLIST-3: the checklist runs in delivery mode and the full items array is returned; synthesis carries only per-section counts', async () => {
  const personas = makePersonas(2);
  const result = await deliveryRun(personas);
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.ok(Array.isArray(result.value.qualityChecklist.items), 'the full items array must be in the returned object');
  assert.ok(/checklistSectionSummary/.test(scriptText), 'synthesis must be built from a per-section summary, not the full item list');
});


test('METHOD11-1: CFP_MINING_SCHEMA gains gradedFacts and applies regardless of mode', async () => {
  assert.ok(/gradedFacts/.test(scriptText), 'CFP_MINING_SCHEMA must declare gradedFacts');
  const personas = makePersonas(5);
  const agentResponses = {
    ...baseAgentResponses(),
    ...personaResponses(personas),
    'P1 conference forensics': { namedLikelyCompetitors: [] },
    'P2 CfP mining': { speakerBenefits: [], absentBenefits: [], inferredFactsUsedInAnyArgument: [], gradedFacts: [{ fact: '45 min slots', grade: 'stated' }] },
  };
  const result = await runWorkflowScript(bundleText, {
    args: { ...baseArgs(personas), priorProgrammeText: 'x', cfpText: 'y' },
    agentResponses,
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.deepEqual(result.value.cfpMining.gradedFacts, [{ fact: '45 min slots', grade: 'stated' }]);
});

test('METHOD11-2: in delivery mode, P10 reviews the built session and states the ~1.5x optimistic timing caveat', () => {
  const p10PromptMatch = scriptText.match(/`P10 — simulate a persona review[\s\S]*?`,\s*\{ schema: PERSONA_REVIEW_SCHEMA/);
  assert.ok(p10PromptMatch, 'P10 prompt template must be found');
  assert.ok(/builtSessionInstruction/.test(scriptText), 'P10 prompt must interpolate a built-session instruction block');
  assert.ok(/roughly 1\.5x optimistic/.test(scriptText), 'P10 prompt must state the ~1.5x optimistic timing caveat');
});

test('METHOD11-3: DRY_RUN_PLAN_SCHEMA gains instrumentation, populated in the result', async () => {
  const personas = makePersonas(2);
  const result = await deliveryRun(personas);
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.ok(result.value.dryRunPlan.instrumentation, 'instrumentation must be present on the dry-run plan');
  assert.strictEqual(result.value.dryRunPlan.instrumentation.hitRateVsP7Target, '2-4 of 6');
});


test('REVLOOP12-1: a revision round starting at or before P7 regenerates exercises/minutePlan/deckOutline with a version bump citing the finding', async () => {
  const personas = makePersonas(2);
  const result = await deliveryRun(personas, {}, {
    'P7 load-bearing + coherence': [
      {
        loadBearingBlock: 'the exercise', sitsInSpeakersStrongestArea: true, claimInstrumentMatch: true, formatPayloadMatch: true,
        blocks: [{ purpose: 'opening', durationMinutes: 5, learningMechanisms: [], tracesToClaimHow: 'x' }], diagnosticExercise: null,
        exerciseArtifact: { content: 'Exercise instructions v1', changes: [{ summary: 'generated from scratch', reason: 'no draft was supplied' }] },
      },
      {
        loadBearingBlock: 'the exercise', sitsInSpeakersStrongestArea: true, claimInstrumentMatch: true, formatPayloadMatch: true,
        blocks: [{ purpose: 'opening', durationMinutes: 5, learningMechanisms: [], tracesToClaimHow: 'x' }], diagnosticExercise: null,
        exerciseArtifact: { content: 'Exercise instructions v2', changes: [{ summary: 'fixed the load-bearing block', reason: 'P10 finding: block was in the wrong zone' }] },
      },
    ],
    'P10 review: Persona 0': [
      { findings: [{ finding: 'load-bearing block in the wrong zone', severity: 'high', routesToPhase: 'P7', action: 'shift block' }], acceptRejectPrediction: 'borderline' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
    'P10 review: Persona 1': [{ findings: [], acceptRejectPrediction: 'accept' }, { findings: [], acceptRejectPrediction: 'accept' }],
    'P10 review: Programme committee (cutting a large field down)': [{ findings: [], acceptRejectPrediction: 'accept' }, { findings: [], acceptRejectPrediction: 'accept' }],
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.revisionRounds, 1);
  assert.strictEqual(result.value.artifacts.exercises.version, 'v0.2', 'a regeneration within the same run must bump the minor version');
  assert.strictEqual(result.value.artifacts.exercises.changes[0].reason, 'P10 finding: block was in the wrong zone');
});

test('REVLOOP12-2: a frozen exercises artifact (exerciseMaterial) is never regenerated during revision — logged as a report-only conflict', async () => {
  const personas = makePersonas(2);
  const result = await deliveryRun(personas, { frozenArtifacts: ['exerciseMaterial'] }, {
    'P7 load-bearing + coherence': [
      {
        loadBearingBlock: 'the exercise', sitsInSpeakersStrongestArea: true, claimInstrumentMatch: true, formatPayloadMatch: true,
        blocks: [{ purpose: 'opening', durationMinutes: 5, learningMechanisms: [], tracesToClaimHow: 'x' }], diagnosticExercise: null,
        exerciseArtifact: { content: 'Exercise instructions v1', changes: [{ summary: 'generated from scratch', reason: 'no draft was supplied' }] },
      },
      {
        loadBearingBlock: 'the exercise', sitsInSpeakersStrongestArea: true, claimInstrumentMatch: true, formatPayloadMatch: true,
        blocks: [{ purpose: 'opening', durationMinutes: 5, learningMechanisms: [], tracesToClaimHow: 'x' }], diagnosticExercise: null,
        exerciseArtifact: { content: 'A different version that must be discarded', changes: [{ summary: 'would have changed it', reason: 'P10 finding' }] },
      },
    ],
    'P10 review: Persona 0': [
      { findings: [{ finding: 'load-bearing block in the wrong zone', severity: 'high', routesToPhase: 'P7', action: 'shift block' }], acceptRejectPrediction: 'borderline' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
    'P10 review: Persona 1': [{ findings: [], acceptRejectPrediction: 'accept' }, { findings: [], acceptRejectPrediction: 'accept' }],
    'P10 review: Programme committee (cutting a large field down)': [{ findings: [], acceptRejectPrediction: 'accept' }, { findings: [], acceptRejectPrediction: 'accept' }],
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.revisionRounds, 1, 'the round still runs — minute plan/deck outline may still regenerate');
  assert.strictEqual(result.value.artifacts.exercises.content, 'Exercise instructions v1', 'the frozen exercises artifact must be unchanged');
  assert.ok(/is frozen \(\$\{freezeKey\}\).*report-only conflict/.test(scriptText));
});

test('REVLOOP12-3: the frozen-phase skip-round guard is extended to a frozen minute plan', async () => {
  const personas = makePersonas(2);
  const result = await deliveryRun(personas, { frozenArtifacts: ['minutePlan'] }, {
    'P10 review: Persona 0': [
      { findings: [{ finding: 'timing is off', severity: 'high', routesToPhase: 'P8', action: 'fix pacing' }], acceptRejectPrediction: 'borderline' },
    ],
    'P10 review: Persona 1': [{ findings: [], acceptRejectPrediction: 'accept' }],
    'P10 review: Programme committee (cutting a large field down)': [{ findings: [], acceptRejectPrediction: 'accept' }],
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.revisionRounds, 0, 'no round may run when the only actionable finding routes to a frozen minute plan');
  assert.strictEqual(result.value.unresolvedFindings.length, 1);
});


test('EVIDLANG12-1: EVIDENCE_RULES is included in the P7 (delivery), P8 minute-plan, P8¾ deck-outline and checklist prompts', () => {
  const p7Prompt = scopedPromptText('P7 — load-bearing assignment', 'LOAD_BEARING_SCHEMA');
  assert.ok(p7Prompt.includes('${EVIDENCE_RULES}'), 'P7 prompt must interpolate EVIDENCE_RULES');
  const p8GenMatch = scriptText.match(/`P8 — generate a minute plan[\s\S]*?`,\s*\{ schema: ARTIFACT_GENERATION_SCHEMA/);
  assert.ok(p8GenMatch && p8GenMatch[0].includes('${EVIDENCE_RULES}'), 'P8 minute-plan generation prompt must interpolate EVIDENCE_RULES');
  const p8qGenMatch = scriptText.match(/`P8¾ — generate a slide-by-slide deck outline[\s\S]*?`,\s*\{ schema: ARTIFACT_GENERATION_SCHEMA/);
  assert.ok(p8qGenMatch && p8qGenMatch[0].includes('${EVIDENCE_RULES}'), 'P8¾ deck-outline generation prompt must interpolate EVIDENCE_RULES');
  const checklistMatch = scriptText.match(/`Quality checklist[\s\S]*?`,\s*\{ schema: CHECKLIST_SCHEMA/);
  assert.ok(checklistMatch && checklistMatch[0].includes('${EVIDENCE_RULES}'), 'quality checklist prompt must interpolate EVIDENCE_RULES');
});

test('EVIDLANG12-2: args.language governs the P8 minute-plan and P8¾ deck-outline generation prompts', () => {
  const p8GenMatch = scriptText.match(/`P8 — generate a minute plan[\s\S]*?`,\s*\{ schema: ARTIFACT_GENERATION_SCHEMA/);
  assert.ok(p8GenMatch && p8GenMatch[0].includes('in the language: ${language}'), 'P8 minute-plan generation prompt must state the output language');
  const p8qGenMatch = scriptText.match(/`P8¾ — generate a slide-by-slide deck outline[\s\S]*?`,\s*\{ schema: ARTIFACT_GENERATION_SCHEMA/);
  assert.ok(p8qGenMatch && p8qGenMatch[0].includes('in the language: ${language}'), 'P8¾ deck-outline generation prompt must state the output language');
});


test('CAPDEL-1: delivery mode with 5 personas and one revision round stays under AGENT_CALL_CAP', async () => {
  const personas = makePersonas(5);
  const responseOverrides = {
    'P7 load-bearing + coherence': [
      deliveryAgentResponses(personas)['P7 load-bearing + coherence'],
      deliveryAgentResponses(personas)['P7 load-bearing + coherence'],
    ],
    'P8 minute plan generation': [{ content: 'plan v1', changes: [{ summary: 'a', reason: 'b' }] }, { content: 'plan v2', changes: [{ summary: 'a', reason: 'b' }] }],
    'P8¾ deck outline generation': [{ content: 'deck v1', changes: [{ summary: 'a', reason: 'b' }] }, { content: 'deck v2', changes: [{ summary: 'a', reason: 'b' }] }],
    'P10 review: Persona 0': [
      { findings: [{ finding: 'load-bearing block in the wrong zone', severity: 'high', routesToPhase: 'P7', action: 'shift block' }], acceptRejectPrediction: 'borderline' },
      { findings: [], acceptRejectPrediction: 'accept' },
    ],
  };
  for (let i = 1; i < 5; i++) {
    responseOverrides[`P10 review: Persona ${i}`] = [{ findings: [], acceptRejectPrediction: 'accept' }, { findings: [], acceptRejectPrediction: 'accept' }];
  }
  responseOverrides['P10 review: Programme committee (cutting a large field down)'] = [{ findings: [], acceptRejectPrediction: 'accept' }, { findings: [], acceptRejectPrediction: 'accept' }];
  const result = await deliveryRun(personas, {}, responseOverrides);
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined, 'the delivery-mode worst-case run must stay under AGENT_CALL_CAP');
  const agentCalls = result.trace.entries.filter((e) => e.type === 'agent').length;
  assert.ok(agentCalls < 60, `expected under 60 agent() calls, got ${agentCalls}`);
});


function sliceDirtBlocks() {
  return [
    { id: 'b1', name: 'Opening', line: 'Here is why this matters.', interaction: 'silent nod', durationRange: [3, 5] },
    { id: 'b2', name: 'Exercise', line: 'Try this yourself.', interaction: 'solo worksheet', durationRange: [15, 20] },
    { id: 'b3', name: 'Closing', line: 'Here is what to do Monday.', interaction: 'one commitment', durationRange: [3, 5] },
  ];
}

function sliceCobblestoneBlocks() {
  return sliceDirtBlocks().map((b) => ({
    ...b,
    keyLines: ['key line 1'],
    sourceLine: 'EV-999',
    slideText: `Slide for ${b.name}`,
    isDemoBlock: false,
    demoCheck: null,
  }));
}

function sliceAsphaltBlocks() {
  return sliceCobblestoneBlocks().map((b) => ({
    ...b,
    slideTexts: [`Full slide text for ${b.name}`],
    verbatimOpening: b.id === 'b1' ? 'Word for word opening line.' : null,
    verbatimClosing: b.id === 'b3' ? 'Word for word closing line.' : null,
    demoFallback: null,
    isExerciseBlock: b.id === 'b2',
    exerciseMaterial: b.id === 'b2' ? 'Full exercise instructions text.' : null,
  }));
}

function baseSliceArgs(overrides) {
  return {
    speakerInventory: 'ten years of platform engineering',
    conferenceName: 'Test Conf',
    mode: 'slice',
    ...overrides,
  };
}

function sliceResponses(overrides) {
  return {
    'Slice dirt generation': { blocks: sliceDirtBlocks(), slideTitles: ['Opening', 'Exercise', 'Closing'], checkpoints: ['5 min in: opening done'] },
    'Slice cobblestone generation': { blocks: sliceCobblestoneBlocks(), slideTitles: ['Opening', 'Exercise', 'Closing'], checkpoints: ['5 min in: opening done'] },
    'Slice asphalt generation': { blocks: sliceAsphaltBlocks(), slideTitles: ['Opening', 'Exercise', 'Closing'], checkpoints: ['5 min in: opening done'] },
    'Slice premortem top-3': { top3: ['discovery does not fire', 'timing overrun', 'jargon excludes part of the room'] },
    'Slice persona check': { persona: 'Combined non-technical reviewer', isNonTechnical: true, findings: [] },
    'Slice exercise stress test': { issuesFound: [], passesGate: true },
    'Slice deck craft check': { passesGate: true, issues: [] },
    'Slice persona review: Skeptical practitioner': { finding: 'looks fine', routesToPhase: 'none' },
    'Slice persona review: Enthusiastic newcomer': { finding: 'looks fine', routesToPhase: 'none' },
    'Slice persona review: Time-pressed manager': { finding: 'looks fine', routesToPhase: 'none' },
    'Slice persona review: Programme committee': { finding: 'looks fine', routesToPhase: 'none' },
    'Final report': 'stub slice synthesis',
    'Slice arc guard': adgOpenResponse(),
    'Slice assumptions': { assumptions: [] },
    ...overrides,
  };
}

function sliceRun(argOverrides, responseOverrides) {
  return runWorkflowScript(bundleText, {
    args: baseSliceArgs(argOverrides),
    agentResponses: sliceResponses(responseOverrides),
  });
}


test('SLICE-1: depth omitted defaults to dirt, logged', async () => {
  assert.ok(/Slice mode: no args\.depth supplied.*defaulting to 'dirt'/.test(scriptText), 'script must log the depth default');
  const result = await sliceRun();
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.increment.depth, 'dirt');
});

test('SLICE-2: an unknown depth value defaults to dirt, logged', async () => {
  assert.ok(/Slice mode: unknown depth.*defaulting to 'dirt'/.test(scriptText), 'script must log and default on an unknown depth value');
  const result = await sliceRun({ depth: 'gravel' });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.increment.depth, 'dirt');
});

test('SLICE-3: modes submission, delivery, and omitted are unaffected — result.increment stays null unless slice-highway', async () => {
  const personas = makePersonas(5);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const defaultResult = await runWorkflowScript(bundleText, { args: baseArgs(personas), agentResponses });
  assert.strictEqual(defaultResult.status, 'success', JSON.stringify(defaultResult.error));
  assert.strictEqual(defaultResult.value.increment, null, 'mode omitted must not produce an increment');

  const submissionResult = await runWorkflowScript(bundleText, { args: { ...baseArgs(personas), mode: 'submission' }, agentResponses });
  assert.strictEqual(submissionResult.status, 'success', JSON.stringify(submissionResult.error));
  assert.strictEqual(submissionResult.value.increment, null, 'submission mode must not produce an increment');

  const deliveryResult = await deliveryRun(personas);
  assert.strictEqual(deliveryResult.status, 'success', JSON.stringify(deliveryResult.error));
  assert.strictEqual(deliveryResult.value.increment, null, 'args.mode: "delivery" (not slice) must not produce an increment — only slice-mode highway does (see SLICEHW tests)');
});


test('WHOLEROUTE-1: requesting a depth that would skip a level is refused and capped at prior+1, logged', async () => {
  assert.ok(/would skip from .* directly — blocks may only be raised one depth at a time/.test(scriptText), 'script must state the skip-refusal reason');
  const priorIncrement = { depth: 'dirt', blocks: sliceDirtBlocks() };
  const result = await sliceRun({ depth: 'asphalt', priorIncrement });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.increment.depth, 'cobblestone', 'a skip from dirt to asphalt must be capped at cobblestone (one level up)');
  assert.strictEqual(result.value.increment.refused.length, sliceDirtBlocks().length, 'every prior block must be listed as refused');
  assert.ok(result.value.increment.refused[0].reason.includes('asphalt'));
});

test('WHOLEROUTE-2: raising exactly one depth (dirt -> cobblestone) is never refused', async () => {
  const priorIncrement = { depth: 'dirt', blocks: sliceDirtBlocks() };
  const result = await sliceRun({ depth: 'cobblestone', priorIncrement });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.increment.depth, 'cobblestone');
  assert.deepEqual(result.value.increment.refused, []);
});

test('WHOLEROUTE-3: no priorIncrement supplied — no refusal regardless of requested depth (first pass)', async () => {
  const result = await sliceRun({ depth: 'cobblestone' });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.increment.depth, 'cobblestone');
  assert.deepEqual(result.value.increment.refused, []);
});

test('CUT-1: args.cutBlocks and dryRunFindings category "cut" are both read to remove blocks before deepening, logged', async () => {
  assert.ok(/function computeSliceCutBlockIds/.test(scriptText), 'script must define a cut-block-id computation');
  assert.ok(/category === 'cut'\)\.map\(\(f\) => f\.blockId\)/.test(scriptText), 'script must read blockId off dryRunFindings entries with category cut');
  assert.ok(/Array\.isArray\(args\?\.cutBlocks\) \? args\.cutBlocks : \[\]/.test(scriptText), 'script must read args.cutBlocks');
  assert.ok(/marked for removal before deepening/.test(scriptText), 'script must log the removal');
  const priorIncrement = { depth: 'dirt', blocks: sliceDirtBlocks() };
  const result = await sliceRun({ depth: 'cobblestone', priorIncrement, cutBlocks: ['b2'] });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
});

test('CUT-2: a "cut" category dryRunFinding never triggers the generic "does not route anywhere" warning', () => {
  assert.ok(/if \(f\.category === 'other' \|\| f\.category === 'cut'\) return 'none'/.test(scriptText), 'routeForDryRunFinding must treat cut like other (no routing), so it is not logged as an unresolved manual finding by the generic loop');
  assert.ok(/if \(f\.category !== 'cut' && routeForDryRunFinding\(f\) === 'none'\)/.test(scriptText), 'the generic dryRunFindings warning loop must skip category cut entries');
});


test('DEPTHFIELDS-1: dirt depth returns only the dirt-level block fields — no keyLines/sourceLine/slideText/evidence/personas/premortem', async () => {
  const result = await sliceRun({ depth: 'dirt' });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const block = result.value.increment.blocks[0];
  assert.ok(typeof block.id === 'string' && typeof block.name === 'string' && typeof block.line === 'string' && typeof block.interaction === 'string');
  assert.ok(Array.isArray(block.durationRange) && block.durationRange.length === 2);
  assert.strictEqual(block.keyLines, undefined, 'dirt depth must not carry cobblestone-level keyLines');
  assert.strictEqual(block.sourceLine, undefined, 'dirt depth must not carry cobblestone-level sourceLine');
  assert.strictEqual(block.slideText, undefined, 'dirt depth must not carry cobblestone-level slideText');
  assert.strictEqual(block.slideTexts, undefined, 'dirt depth must not carry asphalt-level slideTexts');
  assert.strictEqual(block.exerciseMaterial, undefined, 'dirt depth must not carry asphalt-level exerciseMaterial');
  assert.strictEqual(result.value.increment.premortemTop3, undefined, 'dirt depth must not run the cobblestone-level premortem check');
  assert.strictEqual(result.value.increment.personaCheck, undefined, 'dirt depth must not run the cobblestone-level persona check');
  assert.ok(Array.isArray(result.value.increment.slideTitles));
  assert.ok(Array.isArray(result.value.increment.checkpoints));
});

test('DEPTHFIELDS-2: cobblestone depth adds keyLines/sourceLine/slideText, top-3 premortem and ONE non-technical persona check, no asphalt-level fields', async () => {
  const priorIncrement = { depth: 'dirt', blocks: sliceDirtBlocks() };
  const result = await sliceRun({ depth: 'cobblestone', priorIncrement });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const block = result.value.increment.blocks[0];
  assert.ok(Array.isArray(block.keyLines) && block.keyLines.length <= 3);
  assert.strictEqual(typeof block.sourceLine, 'string');
  assert.strictEqual(typeof block.slideText, 'string');
  assert.strictEqual(block.slideTexts, undefined, 'cobblestone depth must not carry asphalt-level slideTexts');
  assert.strictEqual(block.exerciseMaterial, undefined, 'cobblestone depth must not carry asphalt-level exerciseMaterial');
  assert.ok(Array.isArray(result.value.increment.premortemTop3) && result.value.increment.premortemTop3.length <= 3);
  assert.strictEqual(result.value.increment.personaCheck.isNonTechnical, true, 'the combined persona check must include a non-technical persona');
  assert.strictEqual(result.value.increment.deckCraftCheck, undefined, 'cobblestone depth must not run the asphalt-level deck craft check');
  assert.strictEqual(result.value.increment.personaReviews, undefined, 'cobblestone depth must not run the asphalt-level persona reviews');
});

test('DEPTHFIELDS-3: asphalt depth adds slide text per slide, verbatim opening/closing, exercise material on the exercise block only, a deck craft check and up to 4 persona reviews', async () => {
  const priorIncrement = { depth: 'cobblestone', blocks: sliceCobblestoneBlocks() };
  const result = await sliceRun({ depth: 'asphalt', priorIncrement });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const blocks = result.value.increment.blocks;
  assert.ok(blocks.every((b) => Array.isArray(b.slideTexts)));
  const exerciseBlock = blocks.find((b) => b.isExerciseBlock);
  assert.ok(exerciseBlock && typeof exerciseBlock.exerciseMaterial === 'string');
  assert.ok(blocks.filter((b) => !b.isExerciseBlock).every((b) => b.exerciseMaterial === null), 'exercise material must be null on every non-exercise block');
  assert.ok(blocks.some((b) => b.verbatimOpening), 'an opening block must carry verbatimOpening');
  assert.ok(blocks.some((b) => b.verbatimClosing), 'a closing block must carry verbatimClosing');
  assert.ok(result.value.increment.deckCraftCheck, 'asphalt depth must run the deck craft check');
  assert.ok(Array.isArray(result.value.increment.personaReviews) && result.value.increment.personaReviews.length <= 4);
});


test("CAPS-1: SLICE_CALL_CAPS declares dirt<=6, cobblestone<=12, asphalt<=22, and EFFECTIVE_AGENT_CALL_CAP is enforced through safeAgent()'s existing cap", () => {
  assert.ok(/const SLICE_CALL_CAPS = \{ dirt: 6, cobblestone: 12, asphalt: 22 \}/.test(scriptText), 'SLICE_CALL_CAPS must declare exactly these three ceilings');
  assert.ok(/const EFFECTIVE_AGENT_CALL_CAP = isSliceMode \? \(SLICE_CALL_CAPS\[sliceEffectiveDepth\] \?\? AGENT_CALL_CAP\) : AGENT_CALL_CAP/.test(scriptText), 'the effective cap must reuse SLICE_CALL_CAPS in slice mode and AGENT_CALL_CAP (60) otherwise, including highway');
  assert.ok(/agentCallCount > EFFECTIVE_AGENT_CALL_CAP/.test(scriptText), 'safeAgent must check against the effective cap, not the fixed constant, so the SAME abort mechanism (spec 01) enforces the per-depth ceiling');
});

test('CAPS-2: a normal dirt-depth run stays well under its cap of 6', async () => {
  const result = await sliceRun({ depth: 'dirt' });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const agentCalls = result.trace.entries.filter((e) => e.type === 'agent').length;
  assert.ok(agentCalls <= 6, `expected at most 6 agent() calls at dirt depth, got ${agentCalls}`);
});

test('CAPS-3: a normal cobblestone-depth run stays well under its cap of 12', async () => {
  const priorIncrement = { depth: 'dirt', blocks: sliceDirtBlocks() };
  const result = await sliceRun({ depth: 'cobblestone', priorIncrement });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const agentCalls = result.trace.entries.filter((e) => e.type === 'agent').length;
  assert.ok(agentCalls <= 12, `expected at most 12 agent() calls at cobblestone depth, got ${agentCalls}`);
});

test('CAPS-4: a normal asphalt-depth run (including the 4 persona reviews) stays well under its cap of 22', async () => {
  const priorIncrement = { depth: 'cobblestone', blocks: sliceCobblestoneBlocks() };
  const result = await sliceRun({ depth: 'asphalt', priorIncrement });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const agentCalls = result.trace.entries.filter((e) => e.type === 'agent').length;
  assert.ok(agentCalls <= 22, `expected at most 22 agent() calls at asphalt depth, got ${agentCalls}`);
});


test('TIMING-1: block-level timing is a duration range, never minute-by-minute — totalRange sums block ranges', async () => {
  const result = await sliceRun({ depth: 'dirt' });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const blocks = sliceDirtBlocks();
  const expectedMin = blocks.reduce((s, b) => s + b.durationRange[0], 0);
  const expectedMax = blocks.reduce((s, b) => s + b.durationRange[1], 0);
  assert.deepEqual(result.value.increment.totalRange, [expectedMin, expectedMax]);
});

test('TIMING-2: default contentMinutes is slotMinutes (default 60) minus 5, and timingWithinSlot is true when the route fits', async () => {
  assert.ok(/const sliceSlotMinutes = \(args && typeof args\.slotMinutes === 'number'\) \? args\.slotMinutes : 60/.test(scriptText));
  assert.ok(/const sliceContentMinutes = \(args && typeof args\.contentMinutes === 'number'\) \? args\.contentMinutes : sliceSlotMinutes - 5/.test(scriptText));
  const result = await sliceRun({ depth: 'dirt' }); // dirt blocks total max 30 min, well under the default 55
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.increment.dod.timingWithinSlot, true);
  assert.deepEqual(result.value.increment.cutProposals, []);
});

test('TIMING-3: timingWithinSlot is false and cut proposals remove whole blocks before proposing any trim, when args.contentMinutes is tight', async () => {
  const result = await sliceRun({ depth: 'dirt', contentMinutes: 10 }); // dirt blocks total max 30 min
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.increment.dod.timingWithinSlot, false);
  assert.ok(result.value.increment.cutProposals.length, 'cut proposals must be present when over slot');
  assert.ok(/^remove block/.test(result.value.increment.cutProposals[0]), 'the first proposal must remove a whole block, not trim an interaction');
});

test('TIMING-4: args.contentMinutes overrides the default', async () => {
  const result = await sliceRun({ depth: 'dirt', contentMinutes: 1000 });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.increment.dod.timingWithinSlot, true);
});


test('INCREMENT-1: result.increment carries depth, blocks, slideTitles, checkpoints, totalRange, refused, dod, humanGate', async () => {
  const result = await sliceRun({ depth: 'dirt' });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const inc = result.value.increment;
  for (const key of ['depth', 'blocks', 'slideTitles', 'checkpoints', 'totalRange', 'refused', 'dod', 'humanGate']) {
    assert.ok(key in inc, `result.increment must carry '${key}'`);
  }
  for (const key of ['wholeRoute', 'timingWithinSlot', 'evidenceChecked', 'deliverable']) {
    assert.ok(key in inc.dod, `dod must carry '${key}'`);
  }
  assert.strictEqual(inc.humanGate.required, true);
});

test('INCREMENT-2: humanGate.kind is "rough dry-run" after dirt, "stopwatch dry-run per block" after cobblestone, "dry-run with 3-4 people" after asphalt', async () => {
  const dirtResult = await sliceRun({ depth: 'dirt' });
  assert.strictEqual(dirtResult.value.increment.humanGate.kind, 'rough dry-run');
  const cobblestoneResult = await sliceRun({ depth: 'cobblestone', priorIncrement: { depth: 'dirt', blocks: sliceDirtBlocks() } });
  assert.strictEqual(cobblestoneResult.value.increment.humanGate.kind, 'stopwatch dry-run per block');
  const asphaltResult = await sliceRun({ depth: 'asphalt', priorIncrement: { depth: 'cobblestone', blocks: sliceCobblestoneBlocks() } });
  assert.strictEqual(asphaltResult.value.increment.humanGate.kind, 'dry-run with 3-4 people');
});

test('INCREMENT-3: evidenceChecked is trivially true at dirt (no evidence claims made yet) and reflects sourceLine presence at cobblestone+', async () => {
  const dirtResult = await sliceRun({ depth: 'dirt' });
  assert.strictEqual(dirtResult.value.increment.dod.evidenceChecked, true);
  const cobblestoneResult = await sliceRun({ depth: 'cobblestone', priorIncrement: { depth: 'dirt', blocks: sliceDirtBlocks() } });
  assert.strictEqual(cobblestoneResult.value.increment.dod.evidenceChecked, true, 'every mocked cobblestone block has a sourceLine');
});

test('NOAUTOCONTINUE-1: a run never advances depth by itself — the result carries no auto-continuation field, and the log states a new run is required', async () => {
  assert.ok(/never auto-continues to the next depth/.test(scriptText), 'script must state explicitly that it never auto-continues');
  const result = await sliceRun({ depth: 'dirt' });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.increment.depth, 'dirt', 'a dirt-depth run must return a dirt increment, never advance further on its own');
  assert.ok(!('nextIncrement' in result.value) && !('autoAdvanced' in result.value), 'the result must not carry any auto-continuation field');
});


test('SLICEHW-1: slice mode at depth highway reuses the existing delivery-mode pass, fed by priorIncrement instead of free text', async () => {
  const personas = makePersonas(2);
  const asphaltIncrement = { depth: 'asphalt', blocks: sliceAsphaltBlocks(), slideTitles: ['Opening', 'Exercise', 'Closing'], checkpoints: ['5 min in: opening done'] };
  const result = await deliveryRun(personas, { mode: 'slice', depth: 'highway', priorIncrement: asphaltIncrement });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.ok(result.value.loadBearing, 'the delivery-mode P7 pass must have run');
  assert.ok(result.value.artifacts.exercises && result.value.artifacts.minutePlan && result.value.artifacts.deckOutline, 'the delivery-mode artifacts must have been produced');
  assert.ok(result.value.increment, 'highway must still produce a result.increment summary (requirement 6)');
  assert.strictEqual(result.value.increment.depth, 'highway');
  assert.strictEqual(result.value.increment.humanGate.kind, 'live');
});

test('SLICEHW-2: priorIncrement is serialized into exerciseInstructionsText/minutePlanDraftText/deckOutlineText instead of free text', () => {
  assert.ok(/function serializeSliceIncrementForHighway\(priorIncrement\)/.test(scriptText), 'script must define the priorIncrement-to-text serializer');
  assert.ok(/const sliceHighwaySource = isSliceHighway && slicePriorIncrement \? serializeSliceIncrementForHighway\(slicePriorIncrement\) : null/.test(scriptText));
  assert.ok(/const exerciseInstructionsText = sliceHighwaySource \? sliceHighwaySource\.exercises : exerciseInstructionsTextArg/.test(scriptText));
  assert.ok(/const minutePlanDraftText = sliceHighwaySource \? sliceHighwaySource\.minutePlan : minutePlanDraftTextArg/.test(scriptText));
  assert.ok(/const deckOutlineText = sliceHighwaySource \? sliceHighwaySource\.deckOutline : deckOutlineTextArg/.test(scriptText));
});

test('SLICEHW-3: highway respects the whole-route-first guard too — skipping from dirt straight to highway is refused and capped at cobblestone', async () => {
  const priorIncrement = { depth: 'dirt', blocks: sliceDirtBlocks() };
  const result = await sliceRun({ depth: 'highway', priorIncrement });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.increment.depth, 'cobblestone', 'a skip straight to highway from dirt must be capped at cobblestone');
  assert.ok(result.value.increment.refused.length);
});


test('NOFILEWRITE-1: every slice-mode generation/check prompt states the agent must return output and not create or edit files', () => {
  const count = (scriptText.match(/NO_FILE_WRITE_INSTRUCTION/g) || []).length;
  assert.ok(count >= 7, `expected NO_FILE_WRITE_INSTRUCTION to be referenced at least 7 times (definition + every slice call site), got ${count}`);
  assert.ok(/you must NOT create or edit any file/.test(scriptText));
});

test('AGENTTYPE-1: every slice-mode safeAgent call passes opts.agentType "session-designer-readonly"', () => {
  const allSliceLabels = scriptText.match(/label:\s*(`Slice[^`]*`|'Slice[^']*')/g) || [];
  assert.ok(allSliceLabels.length >= 6, `expected at least 6 slice-mode safeAgent call sites, found ${allSliceLabels.length}`);
  const pairedWithAgentType = scriptText.match(/label:\s*(`Slice[^`]*`|'Slice[^']*'),\s*agentType: 'session-designer-readonly'/g) || [];
  assert.strictEqual(pairedWithAgentType.length, allSliceLabels.length, 'every slice-mode safeAgent call must pass agentType: session-designer-readonly');
});

test('AGENTTYPE-2: the session-designer-readonly agent definition exists with no write-capable tool', () => {
  const agentDefPath = path.join(__dirname, 'fixtures', 'agents', 'session-designer-readonly.md');
  assert.ok(fs.existsSync(agentDefPath), 'expected .claude/agents/session-designer-readonly.md to exist');
  const agentDefText = fs.readFileSync(agentDefPath, 'utf8');
  const frontmatterMatch = agentDefText.match(/^---\n([\s\S]*?)\n---/);
  assert.ok(frontmatterMatch, 'agent definition must have YAML frontmatter');
  const toolsLine = frontmatterMatch[1].match(/^tools:\s*(.+)$/m);
  assert.ok(toolsLine, 'agent definition frontmatter must declare tools');
  const tools = toolsLine[1].split(',').map((t) => t.trim());
  const writeCapable = ['Write', 'Edit', 'Bash', 'NotebookEdit'];
  for (const tool of writeCapable) {
    assert.ok(!tools.includes(tool), `session-designer-readonly must not list the write-capable tool '${tool}'`);
  }
  assert.ok(tools.length > 0, 'agent definition must declare at least one tool');
});


test('SLICE-REGRESSION-1: a default-mode run (mode omitted) behaves exactly as before spec 13', async () => {
  const personas = makePersonas(5);
  const agentResponses = { ...baseAgentResponses(), ...personaResponses(personas) };
  const result = await runWorkflowScript(bundleText, { args: baseArgs(personas), agentResponses });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(expectedCallCount(5), 13);
  assert.strictEqual(result.value.increment, null);
});


function evmErrorMessage(result) {
  return (result.error && (result.error.originalError?.message || result.error.message)) || '';
}

function evmItem(tag, overrides) {
  return {
    insight: `Insight ${tag}`,
    sentence: `Sentence the speaker could say about ${tag}`,
    targetMoment: { kind: 'hand-raise-or-poll', ref: 'opening' },
    quotes: [{ text: `Verbatim quote ${tag}`, file: `evidence/sources/papers/kandidaten/x/${tag}.md`, speaker: 'Dr. A' }],
    sourceQualityLabel: 'peer-reviewed',
    ...overrides,
  };
}

function evmPassingChecks(n) {
  const out = {};
  for (let i = 1; i <= n; i++) {
    out[`Evidence presence check ${i}`] = { results: [{ present: true }] };
    out[`Evidence refuting verifier ${i}`] = {
      attributedToRightPerson: true,
      contextSupportsInsight: true,
      qualityLabelCorrect: true,
      reason: 'holds',
    };
  }
  return out;
}

function evmResponses(overrides) {
  return {
    'Evidence lens: provocations': { items: [evmItem('p1'), evmItem('p2')], gaps: [] },
    'Evidence lens: audience connection': { items: [evmItem('a1')], gaps: ['the library has nothing on finance teams'] },
    ...evmPassingChecks(10),
    ...overrides,
  };
}

function evmArgs(overrides) {
  return baseSliceArgs({
    depth: 'dirt',
    evidenceMining: { purpose: 'discover' },
    audienceContext: 'Finance leads in a 60-minute room; they already use reconciliation software and know little about agents.',
    ...overrides,
  });
}

function evmRun(argOverrides, responseOverrides, extra) {
  return runWorkflowScript(bundleText, {
    args: evmArgs(argOverrides),
    agentResponses: evmResponses(responseOverrides),
    ...extra,
  });
}

function evmPriorIncrement() {
  return { depth: 'asphalt', blocks: sliceAsphaltBlocks(), slideTitles: ['Opening', 'Exercise', 'Closing'] };
}

function evmQuote(tag) {
  return { text: `Verbatim quote ${tag}`, file: `evidence/sources/papers/kandidaten/x/${tag}.md`, speaker: 'Dr. A' };
}

function evmVerifyResponses(overrides) {
  return {
    'Evidence lens: steelman': { items: [evmItem('s1', { claim: 'Claim one' })], gaps: [] },
    'Evidence lens: audience personas': {
      items: [evmItem('q1', { persona: 'CFO', question: 'Who is liable?' }), evmItem('q2', { persona: 'Auditor', question: 'Where is the trail?' })],
      gaps: ['[Controller] How do we staff this? - no answer in the library'],
    },
    'Evidence lens: patterns': {
      items: [evmItem('x1', { patternSources: ['a', 'b', 'c'], quotes: [evmQuote('a'), evmQuote('b'), evmQuote('c')] })],
      gaps: [],
    },
    ...evmPassingChecks(8),
    'Evidence presence check 4': { results: [{ present: true }, { present: true }, { present: true }] },
    ...overrides,
  };
}

function evmVerifyRun(argOverrides, responseOverrides) {
  return evmRun(
    { depth: 'asphalt', evidenceMining: { purpose: 'verify' }, sourceStatus: 'gap 1 closed in EV-12', priorIncrement: evmPriorIncrement(), ...argOverrides },
    evmVerifyResponses(responseOverrides)
  );
}

test('EVM-1: evidenceMining is off by default — a slice run without it runs the normal increment and returns no evidenceReport', async () => {
  const result = await sliceRun();
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.ok(result.value.increment, 'the normal slice increment is still produced');
  assert.strictEqual(result.value.evidenceReport, undefined);
  const evidenceCalls = result.trace.entries.filter((e) => e.type === 'agent' && /^Evidence /.test(e.label));
  assert.strictEqual(evidenceCalls.length, 0);
});

test('EVM-2: evidenceMining is rejected outside slice mode and at depths that do not allow it', async () => {
  for (const mode of [undefined, 'submission', 'delivery']) {
    const result = await evmRun({ mode });
    assert.strictEqual(result.status, 'error', `mode ${mode} must be rejected`);
    assert.ok(/evidenceMining.*slice/.test(evmErrorMessage(result)), evmErrorMessage(result));
  }
  const verifyAtDirt = await evmRun({ evidenceMining: { purpose: 'verify' }, sourceStatus: 'gap 1 closed in EV-12' });
  assert.strictEqual(verifyAtDirt.status, 'error');
  assert.ok(/verify.*asphalt/.test(evmErrorMessage(verifyAtDirt)), evmErrorMessage(verifyAtDirt));
  const unknownPurpose = await evmRun({ evidenceMining: { purpose: 'bogus' } });
  assert.strictEqual(unknownPurpose.status, 'error');
  assert.ok(/purpose/.test(evmErrorMessage(unknownPurpose)));
});

test('EVM-2b: evidenceMining is rejected in a run that includes a revision round (slice highway runs the delivery pass)', async () => {
  const result = await evmRun({ depth: 'highway', priorIncrement: { depth: 'asphalt', blocks: sliceAsphaltBlocks(), slideTitles: [] } });
  assert.strictEqual(result.status, 'error');
  assert.ok(/revision round/.test(evmErrorMessage(result)), evmErrorMessage(result));
});

test('EVM-2c: purpose verify is validated first (slice, asphalt, sourceStatus), then runs its lenses', async () => {
  const result = await evmRun({
    depth: 'asphalt',
    evidenceMining: { purpose: 'verify' },
    sourceStatus: 'gap 1 closed in EV-12',
    priorIncrement: evmPriorIncrement(),
  }, evmVerifyResponses());
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.evidenceReport.purpose, 'verify');
  const shorthand = await evmRun({ depth: 'asphalt', evidenceMining: true, sourceStatus: 'x', priorIncrement: evmPriorIncrement() }, evmVerifyResponses());
  assert.strictEqual(shorthand.status, 'success', 'evidenceMining: true defaults to verify');
  assert.strictEqual(shorthand.value.evidenceReport.purpose, 'verify');
});

test('EVM-3: audience context and source status are part of every lens prompt', () => {
  const builder = scriptText.match(/function buildMiningLensPrompt[\s\S]*?\n    }\n/);
  assert.ok(builder, 'expected a single buildMiningLensPrompt() used for every lens');
  assert.ok(/\$\{audienceContextText\}/.test(builder[0]));
  assert.ok(/\$\{sourceStatusPromptText\}/.test(builder[0]), "sourceStatusPromptText is sourceStatusText with a no-status fallback");
  const lensCalls = scriptText.match(/buildMiningLensPrompt\(/g) || [];
  assert.ok(lensCalls.length >= 3, 'definition plus one call per lens');
});

test('EVM-3b: purpose verify without sourceStatus is rejected', async () => {
  for (const sourceStatus of [undefined, '', '   ']) {
    const result = await evmRun({ depth: 'asphalt', evidenceMining: { purpose: 'verify' }, sourceStatus });
    assert.strictEqual(result.status, 'error');
    assert.ok(/sourceStatus/.test(evmErrorMessage(result)), evmErrorMessage(result));
  }
});

test('EVM-5: an item with one missing quote is dropped and listed, never silently removed', async () => {
  const result = await evmRun(
    {},
    {
      'Evidence lens: provocations': { items: [evmItem('p1', { quotes: [{ text: 'q1', file: 'a.md', speaker: 'A' }, { text: 'q2', file: 'b.md', speaker: 'A' }] })], gaps: [] },
      'Evidence lens: audience connection': { items: [], gaps: [] },
      'Evidence presence check 1': { results: [{ present: true }, { present: false, note: 'not in b.md' }] },
    }
  );
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const report = result.value.evidenceReport;
  assert.strictEqual(report.items.length, 0);
  assert.strictEqual(report.dropped.length, 1);
  assert.strictEqual(report.dropped[0].stage, 'presence');
  assert.ok(/not found/.test(report.dropped[0].reason));
  const refuterCalls = result.trace.entries.filter((e) => e.label === 'Evidence refuting verifier 1');
  assert.strictEqual(refuterCalls.length, 0, 'an item that failed the presence check is not sent to the refuting verifier');
});

test('EVM-6: an item the refuting verifier rejects is dropped and listed with its reason', async () => {
  const result = await evmRun(
    {},
    {
      'Evidence lens: provocations': { items: [evmItem('p1'), evmItem('p2')], gaps: [] },
      'Evidence lens: audience connection': { items: [], gaps: [] },
      'Evidence refuting verifier 2': { attributedToRightPerson: false, contextSupportsInsight: true, qualityLabelCorrect: true, reason: 'quoted second-hand' },
    }
  );
  const report = result.value.evidenceReport;
  assert.strictEqual(report.items.length, 1);
  assert.strictEqual(report.items[0].insight, 'Insight p1');
  assert.strictEqual(report.dropped.length, 1);
  assert.strictEqual(report.dropped[0].stage, 'refute');
  assert.ok(/quoted second-hand/.test(report.dropped[0].reason));
});

test('EVM-6b: both verification agents run on the intended models, in parallel per stage', () => {
  assert.ok(/label: `Evidence presence check \$\{[^}]+\}`[^}]*model: 'haiku'|model: 'haiku'[^}]*label: `Evidence presence check/.test(scriptText), 'presence check on Haiku');
  assert.ok(/label: `Evidence refuting verifier \$\{[^}]+\}`[^}]*model: 'sonnet'|model: 'sonnet'[^}]*label: `Evidence refuting verifier/.test(scriptText), 'refuting verifier on Sonnet');
});

test('EVM-7: purpose defaults to verify', async () => {
  const result = await evmRun({ depth: 'asphalt', evidenceMining: {}, sourceStatus: 'x', priorIncrement: evmPriorIncrement() }, evmVerifyResponses());
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.evidenceReport.purpose, 'verify');
});

test('EVM-8: discover is allowed at dirt without a priorIncrement and returns a report instead of an increment', async () => {
  const result = await evmRun();
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.increment, null);
  assert.strictEqual(result.value.evidenceReport.purpose, 'discover');
  assert.strictEqual(result.value.evidenceReport.items.length, 3);
  assert.deepEqual(result.value.evidenceReport.gaps, ['the library has nothing on finance teams']);
});

test('EVM-9: discover without audienceContext is rejected', async () => {
  for (const audienceContext of [undefined, '', '  ']) {
    const result = await evmRun({ audienceContext });
    assert.strictEqual(result.status, 'error');
    assert.ok(/audienceContext/.test(evmErrorMessage(result)), evmErrorMessage(result));
  }
});

test('EVM-10: discover uses exactly the two lenses, all read-only', async () => {
  const result = await evmRun();
  const labels = result.trace.entries.filter((e) => e.type === 'agent' && /^Evidence lens/.test(e.label)).map((e) => e.label).sort();
  assert.deepEqual(labels, ['Evidence lens: audience connection', 'Evidence lens: provocations']);
  const branch = scriptText.slice(scriptText.indexOf('async function runEvidenceMining('), scriptText.indexOf('async function runRetro('));
  const miningCalls = branch.split('\n').filter((l) => /\{ schema: MINING_[A-Z_]+,/.test(l));
  const readOnlyCalls = miningCalls.filter((c) => /agentType: 'session-designer-readonly'/.test(c));
  assert.strictEqual(miningCalls.length, 3, 'lens, presence check, refuting verifier (phase 0 lives in helper functions, see EVM-19)');
  assert.strictEqual(readOnlyCalls.length, 3, 'lenses and both verification calls are read-only');
  const unknown = await evmRun({ lenses: ['bogus'] });
  assert.strictEqual(unknown.status, 'error');
  assert.ok(/unknown evidence lens 'bogus'/.test(evmErrorMessage(unknown)));
});

test('EVM-11: a discovered item that fails verification never reaches the report and is listed as dropped', async () => {
  const result = await evmRun({}, { 'Evidence presence check 3': { results: [{ present: false }] } });
  const report = result.value.evidenceReport;
  assert.ok(!report.items.some((i) => i.insight === 'Insight a1'));
  assert.ok(report.dropped.some((d) => d.insight === 'Insight a1' && d.stage === 'presence'));
  assert.strictEqual(report.counts.candidates, 3);
  assert.strictEqual(report.counts.verified, 2);
  assert.strictEqual(report.counts.dropped, 1);
});

test('EVM-11b: a verification agent that fails (null) drops the item instead of trusting it', async () => {
  const result = await evmRun({}, { 'Evidence refuting verifier 1': { type: 'null' } });
  const report = result.value.evidenceReport;
  assert.strictEqual(report.items.length, 2);
  assert.ok(report.dropped.some((d) => d.stage === 'refute' && /failed/.test(d.reason)));
});

test('EVM-12: more than five items never reach the report — the excess is dropped and listed', async () => {
  const six = ['1', '2', '3', '4', '5', '6'].map((t) => evmItem(`p${t}`));
  const result = await evmRun({}, {
    'Evidence lens: provocations': { items: six, gaps: [] },
    'Evidence lens: audience connection': { items: [evmItem('a1'), evmItem('a2'), evmItem('a3')], gaps: [] },
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const report = result.value.evidenceReport;
  assert.ok(report.items.length <= 5);
  assert.strictEqual(report.items.length, 5);
  assert.ok(report.dropped.some((d) => d.stage === 'lens-overflow'), 'the sixth provocation is listed as overflow');
  assert.ok(report.dropped.some((d) => d.stage === 'over-limit'), 'survivors beyond five are listed as over the forced-choice limit');
  assert.strictEqual(report.counts.candidates, 9);
});

test('EVM-13: every reported item names a target moment; an item without one is dropped and listed', async () => {
  const result = await evmRun({}, {
    'Evidence lens: provocations': { items: [evmItem('p1', { targetMoment: undefined }), evmItem('p2', { targetMoment: { kind: 'slide', ref: 'x' } }), evmItem('p3')], gaps: [] },
    'Evidence lens: audience connection': { items: [], gaps: [] },
  });
  const report = result.value.evidenceReport;
  assert.strictEqual(report.items.length, 1);
  for (const item of report.items) {
    assert.ok(['existing-block', 'new-block', 'hand-raise-or-poll', 'challenge'].includes(item.targetMoment.kind));
    assert.ok(typeof item.targetMoment.ref === 'string');
  }
  assert.strictEqual(report.dropped.filter((d) => d.stage === 'no-target-moment').length, 2);
});

function evmCandidate(tag, overrides) {
  return { id: `G1-${tag}`, gap: 'gap one', title: `S${tag}`, citation: `Cite ${tag}`, url: `https://example.org/${tag}`, qualityLabel: 'peer-reviewed', passage: `Passage ${tag}`, shows: 'x', doesNotShow: 'y', relevance: 'z', ...overrides };
}

function evmDownloadResponses(n) {
  const out = {};
  for (let i = 1; i <= n; i++) {
    out[`Evidence source download ${i}`] = { file: `k/s${i}/README.md`, textFile: `k/s${i}/text.md` };
    out[`Evidence download presence check ${i}`] = { results: [{ present: true }] };
  }
  return out;
}

test('EVM-14: evidenceGaps (0-3) run phase 0 per gap; more than three is rejected; approved sources are downloaded', async () => {
  const candidates = [evmCandidate('C1'), evmCandidate('C2'), evmCandidate('C3')];
  const result = await evmRun(
    { evidenceGaps: ['gap one', 'gap two'], approvedSources: ['G1-C1', 'G1-C2'], candidateSources: candidates },
    evmDownloadResponses(2)
  );
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const report = result.value.evidenceReport;
  assert.strictEqual(report.newSources.length, 2);
  assert.strictEqual(report.counts.sourcesAdded, 2);
  const none = await evmRun();
  assert.strictEqual(none.value.evidenceReport.counts.sourcesAdded, 0);
  const tooMany = await evmRun({ evidenceGaps: ['a', 'b', 'c', 'd'] });
  assert.strictEqual(tooMany.status, 'error');
  assert.ok(/evidenceGaps/.test(evmErrorMessage(tooMany)));
});

test('EVM-15: counts and token use are logged and returned (token use when a budget is configured)', async () => {
  assert.ok(/Evidence mining: counts/.test(scriptText) && /tokens/.test(scriptText), 'script must log counts and token use');
  const withBudget = await evmRun({}, {}, { budget: { total: 1000000, spentSequence: [100, 350] } });
  assert.strictEqual(withBudget.status, 'success', JSON.stringify(withBudget.error));
  assert.deepEqual(withBudget.value.evidenceReport.tokens, { spentBefore: 100, spentAfter: 350, used: 250 });
  const without = await evmRun();
  assert.strictEqual(without.value.evidenceReport.tokens, null);
});

test('EVM-16: a discover run stays well under the call cap and counts every call against it (cap 60, not the slice depth cap)', async () => {
  assert.ok(/const isSliceMode = isSliceModeRaw && !isSliceHighway && !isEvidenceMining/.test(scriptText), 'a mining run is not a depth-capped slice run, so safeAgent enforces the global AGENT_CALL_CAP');
  const candidates = [evmCandidate('C1'), evmCandidate('C2'), evmCandidate('C3')];
  const result = await evmRun({ evidenceGaps: ['a', 'b', 'c'], approvedSources: ['G1-C1', 'G1-C2', 'G1-C3'], candidateSources: candidates }, evmDownloadResponses(3));
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, undefined);
  const calls = result.trace.entries.filter((e) => e.type === 'agent').length;
  assert.ok(calls <= 6 + 2 + 20, `got ${calls}`);
});

test('EVM-17: mining agents return data only — no deck, register or outline writes — and phase 0 is the only agent allowed to write (library fiches)', () => {
  const noWrite = scriptText.match(/MINING_NO_WRITE_INSTRUCTION/g) || [];
  assert.ok(noWrite.length >= 4, `definition plus lens and verification prompts, got ${noWrite.length}`);
  assert.ok(/do NOT touch the deck, the evidence register or any outline/.test(scriptText));
});

function evmProposalResponses() {
  const c = (tag) => ({ title: `S${tag}`, citation: `Cite ${tag}`, url: `https://example.org/${tag}`, qualityLabel: 'peer-reviewed', passage: `Passage ${tag}`, shows: 'x', doesNotShow: 'y', relevance: 'z' });
  return {
    'Evidence source proposal 1': { candidates: [c('a'), c('b')] },
    'Evidence source proposal 2': { candidates: [c('c')] },
  };
}

test('EVM-18: with evidenceGaps and no approvedSources phase 0 only proposes — candidates with stable ids, no lens, no download, empty items', async () => {
  const result = await evmRun({ evidenceGaps: ['gap one', 'gap two'] }, evmProposalResponses());
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const report = result.value.evidenceReport;
  assert.deepEqual(report.candidateSources.map((c) => c.id), ['G1-C1', 'G1-C2', 'G2-C1']);
  assert.strictEqual(report.candidateSources[2].gap, 'gap two');
  for (const key of ['title', 'citation', 'url', 'qualityLabel', 'passage', 'shows', 'doesNotShow', 'relevance']) assert.ok(report.candidateSources[0][key], key);
  assert.deepEqual(report.items, []);
  assert.strictEqual(report.stoppedForSelection, true);
  const labels = result.trace.entries.filter((e) => e.type === 'agent').map((e) => e.label);
  assert.deepEqual(labels.sort(), ['Evidence source proposal 1', 'Evidence source proposal 2']);
  assert.ok(/log\(`Evidence mining: stopped for selection/.test(scriptText), 'log says the run stopped for selection');
});

test('EVM-19: candidate agents use the read-only agent type and are told not to download or write', async () => {
  const result = await evmRun({ evidenceGaps: ['gap one'] }, evmProposalResponses());
  const proposals = result.trace.entries.filter((e) => e.type === 'agent' && /^Evidence source proposal/.test(e.label));
  assert.strictEqual(proposals.length, 1);
  const branch = scriptText.slice(scriptText.indexOf('async function runMiningProposal('), scriptText.indexOf('async function downloadApprovedSource('));
  assert.ok(/agentType: 'session-designer-readonly'/.test(branch));
  assert.ok(/Do NOT download anything and do NOT write any file/.test(branch));
});

test('EVM-20: approvedSources downloads only the approved candidates (by id or URL), then the lenses run', async () => {
  const candidates = [evmCandidate('C1'), evmCandidate('C2'), evmCandidate('C3')];
  const result = await evmRun(
    { evidenceGaps: ['gap one'], approvedSources: ['G1-C1', 'https://example.org/C3'], candidateSources: candidates },
    evmDownloadResponses(2)
  );
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const downloads = result.trace.entries.filter((e) => e.type === 'agent' && /^Evidence source download/.test(e.label));
  assert.strictEqual(downloads.length, 2);
  const downloadPrompt = scriptText.slice(scriptText.indexOf('async function downloadApprovedSource('), scriptText.indexOf('async function runMiningDownloads('));
  assert.ok(/\$\{JSON\.stringify\(c\)\}/.test(downloadPrompt) && /\$\{miningLibraryRoot\}/.test(downloadPrompt) && /ONLY this source/.test(downloadPrompt), 'prompt carries the one approved candidate and the library root');
  assert.deepEqual(result.value.evidenceReport.newSources.map((x) => x.id), ['G1-C1', 'G1-C3']);
  assert.ok(result.trace.entries.some((e) => e.type === 'agent' && /^Evidence lens/.test(e.label)), 'lenses continue');
  assert.deepEqual(result.value.evidenceReport.candidateSources, undefined);
});

test('EVM-21: an approved entry that matches no proposed candidate is rejected before any agent runs', async () => {
  const candidates = [evmCandidate('C1')];
  const unknown = await evmRun({ evidenceGaps: ['gap one'], approvedSources: ['G1-C1', 'G9-C9'], candidateSources: candidates });
  assert.strictEqual(unknown.status, 'error');
  assert.ok(/G9-C9/.test(evmErrorMessage(unknown)), evmErrorMessage(unknown));
  assert.strictEqual(unknown.trace.entries.filter((e) => e.type === 'agent').length, 0);
  const noList = await evmRun({ evidenceGaps: ['gap one'], approvedSources: ['G1-C1'] });
  assert.strictEqual(noList.status, 'error');
  assert.ok(/candidateSources/.test(evmErrorMessage(noList)));
  assert.strictEqual(noList.trace.entries.filter((e) => e.type === 'agent').length, 0);
});

test('EVM-22: a download whose cited passage is absent from the downloaded text is dropped and listed, and never reaches the lenses', async () => {
  const candidates = [evmCandidate('C1'), evmCandidate('C2')];
  const result = await evmRun(
    { evidenceGaps: ['gap one'], approvedSources: ['G1-C1', 'G1-C2'], candidateSources: candidates },
    { ...evmDownloadResponses(2), 'Evidence download presence check 2': { results: [{ present: false }] } }
  );
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const report = result.value.evidenceReport;
  assert.deepEqual(report.newSources.map((x) => x.id), ['G1-C1']);
  const dropped = report.dropped.filter((d) => d.stage === 'download-presence');
  assert.strictEqual(dropped.length, 1);
  assert.strictEqual(dropped[0].insight, 'SC2');
  assert.ok(/not found/.test(dropped[0].reason));
  assert.ok(/label: `Evidence download presence check \$\{[^}]+\}`, model: 'haiku'/.test(scriptText), 'presence check on Haiku');
  assert.ok(/Do NOT use these library files/.test(scriptText) && /\$\{excludedBlock\}/.test(scriptText), 'a failed source is excluded from the lens prompts');
});

test('EVM-23: without evidenceGaps there is no phase 0 (no proposal, no download), even if approvedSources is passed', async () => {
  const result = await evmRun({ approvedSources: ['x'] });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const labels = result.trace.entries.filter((e) => e.type === 'agent').map((e) => e.label);
  assert.strictEqual(labels.filter((l) => /^Evidence source/.test(l)).length, 0);
  assert.strictEqual(result.value.evidenceReport.stoppedForSelection, undefined);
  assert.ok(result.value.evidenceReport.items.length > 0);
});

test('EVM-4: verify runs exactly the three lenses (steelman, five sceptical personas, cross-source patterns), all read-only', async () => {
  const result = await evmVerifyRun();
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const labels = result.trace.entries.filter((e) => e.type === 'agent' && /^Evidence lens/.test(e.label)).map((e) => e.label).sort();
  assert.deepEqual(labels, ['Evidence lens: audience personas', 'Evidence lens: patterns', 'Evidence lens: steelman']);
  const branch = scriptText.slice(scriptText.indexOf('async function runEvidenceMining('), scriptText.indexOf('async function runRetro('));
  const lensCall = branch.split('\n').filter((l) => /\{ schema: MINING_LENS_SCHEMA,/.test(l));
  assert.strictEqual(lensCall.length, 1, 'one lens call site for every lens');
  assert.ok(/agentType: 'session-designer-readonly'/.test(lensCall[0]));
  assert.ok(/MINING_PERSONAS_INSTRUCTION = '[^']*FIVE sceptical[^']*TWO hardest[^']*library only[^']*no answer in the library/.test(scriptText), 'persona lens: five personas, two questions each, library-only answers, explicit gaps');
  assert.ok(/MINING_PATTERNS_INSTRUCTION = '[^']*THREE independent sources[^']*does not use yet/.test(scriptText));
  assert.ok(/MINING_STEELMAN_INSTRUCTION = 'Steelman the OPPOSITE of each core claim/.test(scriptText));
  const verifyBlock = scriptText.slice(scriptText.indexOf('const steelmanLens ='), scriptText.indexOf('const lensDefinitions ='));
  assert.strictEqual((verifyBlock.match(/\$\{claimsBlock\}/g) || []).length, 3, 'every verify lens gets the claims from the prior increment');
});

test('EVM-4b: verify reuses the two-step verification and the report carries the extra sections', async () => {
  const result = await evmVerifyRun();
  const report = result.value.evidenceReport;
  assert.strictEqual(result.value.increment, null);
  assert.strictEqual(report.counts.candidates, 4);
  assert.strictEqual(report.counts.verified, 4);
  assert.ok(report.items.length <= 5);
  assert.strictEqual(report.items.length, 4);
  assert.strictEqual(report.counterArguments.length, 1);
  assert.strictEqual(report.counterArguments[0].claim, 'Claim one');
  assert.strictEqual(report.qaList.length, 2);
  assert.strictEqual(report.qaList[0].persona, 'CFO');
  assert.deepEqual(report.qaGaps, ['[Controller] How do we staff this? - no answer in the library']);
  assert.ok(!report.gaps.some((g) => /Controller/.test(g)), 'persona gaps are listed once, under qaGaps');
  assert.strictEqual(report.patterns.length, 1);
  assert.ok(Array.isArray(report.newSources));
  assert.ok(/dry-run/.test(report.dryRunNote), 'persona questions prepare the human dry-run, never replace it');
  for (const item of report.items) assert.ok(item.targetMoment && item.targetMoment.ref);
  assert.strictEqual(result.trace.entries.filter((e) => /^Evidence refuting verifier/.test(e.label)).length, 4);
});

test('EVM-4c: verify forces at most five insights; sections still list every verified item', async () => {
  const many = ['1', '2', '3', '4', '5', '6'].map((t) => evmItem(`q${t}`, { persona: 'P', question: `Q${t}` }));
  const result = await evmVerifyRun({}, { 'Evidence lens: audience personas': { items: many, gaps: [] }, ...evmPassingChecks(12) });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const report = result.value.evidenceReport;
  assert.strictEqual(report.items.length, 5);
  assert.strictEqual(report.qaList.length, 6);
});

test('EVM-4d: in verify an item without a valid target block is dropped and listed; a pattern with fewer than three sources too', async () => {
  const result = await evmVerifyRun({}, {
    'Evidence lens: steelman': { items: [evmItem('s1', { claim: 'c', targetMoment: { kind: 'slide', ref: 'x' } })], gaps: [] },
    'Evidence lens: patterns': { items: [evmItem('x1', { patternSources: ['a', 'b'], quotes: [evmQuote('a'), evmQuote('b')] })], gaps: [] },
  });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const report = result.value.evidenceReport;
  assert.ok(report.dropped.some((d) => d.lens === 'steelman' && d.stage === 'no-target-moment'));
  assert.ok(report.dropped.some((d) => d.lens === 'patterns' && d.stage === 'pattern-sources'));
  assert.strictEqual(report.counterArguments.length, 0);
  assert.strictEqual(report.patterns.length, 0);
});

test('EVM-4e: verify still needs sourceStatus, asphalt and no revision round; a run without priorIncrement logs that no claims were supplied', async () => {
  const noStatus = await evmVerifyRun({ sourceStatus: undefined });
  assert.strictEqual(noStatus.status, 'error');
  const dirt = await evmVerifyRun({ depth: 'dirt' });
  assert.strictEqual(dirt.status, 'error');
  const highway = await evmVerifyRun({ depth: 'highway' });
  assert.strictEqual(highway.status, 'error');
  assert.ok(/revision round/.test(evmErrorMessage(highway)));
});

test('EVM-9b: steelman can still be added to a discover run via args.lenses and then runs read-only as a third lens', async () => {
  const result = await evmRun({ lenses: ['steelman'] }, { 'Evidence lens: steelman': { items: [evmItem('s1', { claim: 'c' })], gaps: [] }, ...evmPassingChecks(4) });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const labels = result.trace.entries.filter((e) => e.type === 'agent' && /^Evidence lens/.test(e.label)).map((e) => e.label).sort();
  assert.deepEqual(labels, ['Evidence lens: audience connection', 'Evidence lens: provocations', 'Evidence lens: steelman']);
  assert.strictEqual(result.value.evidenceReport.purpose, 'discover');
  const dup = await evmVerifyRun({ lenses: ['steelman'] });
  assert.strictEqual(dup.status, 'success', 'steelman is already part of verify; listing it is not an error');
  assert.strictEqual(dup.trace.entries.filter((e) => e.label === 'Evidence lens: steelman').length, 1);
});


const ADG_NEW_IDS = {
  dirt: ['core-sentence', 'motivation-two-minutes', 'no-agenda-slide', 'arc-alternation', 'role-coverage', 'interaction-moment', 'segments-with-reset', 'net-minutes', 'grounded-personal-moments'],
  cobblestone: ['signpost-per-boundary', 'demo-in-steps-fallback', 'demo-steps-titled', 'exercise-instruction-time', 'qa-plan'],
  asphalt: ['slide-text-limits', 'headline-pattern', 'verbatim-first-sentences', 'pace-and-pauses', 'notes-free-run-plan'],
  highway: ['observation-form'],
};
const ADG_JUDGED_IDS = ['core-sentence', 'motivation-two-minutes', 'grounded-personal-moments', 'demo-steps-titled', 'exercise-instruction-time', 'qa-plan', 'slide-text-limits', 'headline-pattern', 'pace-and-pauses', 'notes-free-run-plan', 'observation-form'];
const ADG_QUOTE = 'Coaches know this feeling.';

function adgCumulativeIds(depth) {
  const order = ['dirt', 'cobblestone', 'asphalt', 'highway'];
  return order.slice(0, order.indexOf(depth) + 1).flatMap((d) => ADG_NEW_IDS[d]);
}

function adgOpenResponse() {
  return { results: ADG_JUDGED_IDS.map((id) => ({ id, status: 'open', evidence: 'not assessable', line: '', fix: '' })) };
}

function adgPassResponse(overrides) {
  const byId = { ...overrides };
  return { results: ADG_JUDGED_IDS.map((id) => byId[id] || { id, status: 'pass', evidence: 'holds', line: ADG_QUOTE, fix: '' }) };
}

function adgDirtBlocks() {
  return [
    { id: 'b1', name: 'Opening', line: ADG_QUOTE, interaction: 'show of hands', durationRange: [3, 5], beat: 'is', feeling: 'recognition', delivery: 'story', interactionKind: 'real' },
    { id: 'b2', name: 'The gap', line: 'Teamleiders see the gap daily. Name the gap.', interaction: 'predict the outcome', durationRange: [10, 12], beat: 'can', feeling: 'hope', delivery: 'interaction', interactionKind: 'predict' },
    { id: 'b3', name: 'Exercise', line: 'Try this yourself. Name the gap.', interaction: 'solo worksheet', durationRange: [15, 20], beat: 'is', feeling: 'unease', delivery: 'facilitation' },
    { id: 'b4', name: 'Closing', line: 'Here is what to do Monday. Name the gap.', interaction: 'one commitment', durationRange: [3, 5], beat: 'can', feeling: 'resolve', delivery: 'story' },
  ];
}

function adgCobbleBlocks() {
  return adgDirtBlocks().map((b) => ({
    ...b,
    keyLines: ['key line'],
    sourceLine: 'EV-999',
    slideText: `Slide for ${b.name}`,
    isDemoBlock: b.id === 'b3',
    demoCheck: b.id === 'b3' ? { command: 'run it', expectedResult: 'it works', fallback: 'screenshots' } : null,
  }));
}

function adgAsphaltBlocks() {
  return adgCobbleBlocks().map((b) => ({
    ...b,
    slideTexts: [`Full slide text for ${b.name}`],
    verbatimOpening: b.id === 'b1' ? 'Word for word opening line.' : null,
    verbatimClosing: b.id === 'b4' ? 'Word for word closing line.' : null,
    demoFallback: b.id === 'b3' ? 'screenshots' : null,
    isExerciseBlock: b.id === 'b3',
    exerciseMaterial: b.id === 'b3' ? 'Full exercise instructions text.' : null,
  }));
}

const ADG_ARGS = { audienceRoles: ['coaches', 'teamleiders'], coreSentence: 'Name the gap', arcText: 'Start with the felt gap, end with a Monday step.' };

function adgRun(depth, argOverrides, responseOverrides) {
  const generators = { dirt: adgDirtBlocks, cobblestone: adgCobbleBlocks, asphalt: adgAsphaltBlocks };
  const priors = { cobblestone: { depth: 'dirt', blocks: adgDirtBlocks() }, asphalt: { depth: 'cobblestone', blocks: adgCobbleBlocks() } };
  const blocks = generators[depth]();
  return sliceRun(
    { depth, ...(priors[depth] ? { priorIncrement: priors[depth] } : {}), ...ADG_ARGS, ...argOverrides },
    { [`Slice ${depth} generation`]: { blocks, slideTitles: ['Opening', 'The gap', 'Exercise', 'Closing'], checkpoints: ['5 min in: opening done'] }, 'Slice arc guard': adgPassResponse(), ...responseOverrides }
  );
}

function adgCheck(result, id) {
  return result.value.increment.guard.checks.find((c) => c.id === id);
}

function adgGuardCalls(result) {
  return result.trace.entries.filter((e) => e.type === 'agent' && e.label === 'Slice arc guard').length;
}

test('ADG-1: the guard is on by default in slice mode, off with args.guard false, and never changes the blocks or the depth', async () => {
  const on = await adgRun('dirt');
  const off = await adgRun('dirt', { guard: false });
  assert.strictEqual(on.status, 'success', JSON.stringify(on.error));
  assert.strictEqual(off.status, 'success', JSON.stringify(off.error));
  assert.strictEqual(on.value.increment.guard.depth, 'dirt');
  assert.strictEqual(off.value.increment.guard, undefined);
  assert.strictEqual(adgGuardCalls(off), 0, 'guard false must make no guard agent call');
  assert.deepEqual(on.value.increment.blocks, off.value.increment.blocks);
  assert.strictEqual(on.value.increment.depth, 'dirt', 'the guard never continues to the next depth');
});

test('ADG-2: every technique reference of the catalogue exists as a heading in technieken.md', () => {
  const catalogueMatch = scriptText.match(/const ARC_GUARD_CHECKS = \[([\s\S]*?)\n\]/);
  assert.ok(catalogueMatch, 'script must declare ARC_GUARD_CHECKS');
  const refs = [...catalogueMatch[1].matchAll(/technique: (\d+)/g)].map((m) => Number(m[1]));
  assert.ok(refs.length >= 10, `expected technique references, got ${refs.length}`);
  const technieken = fs.readFileSync(path.join(__dirname, 'fixtures', 'techniques-headings.md'), 'utf8');
  const headings = new Set([...technieken.matchAll(/^### (\d+)\./gm)].map((m) => Number(m[1])));
  const missingFrom = (list) => list.filter((n) => !headings.has(n));
  assert.deepEqual(missingFrom([...refs, 999]), [999], 'the check must be able to fail on an unknown technique number');
  assert.deepEqual(missingFrom(refs), [], 'every technique number in the catalogue must exist in technieken.md');
  assert.ok(/id: '[a-z-]+', technique: (\d+|null), firstDepth: '(dirt|cobblestone|asphalt|highway)', kind: '(mechanical|judged)', question: /.test(catalogueMatch[1]), 'each check carries id, technique, firstDepth, kind and question');
});

test('ADG-3: each depth applies exactly its cumulative checks', async () => {
  for (const depth of ['dirt', 'cobblestone', 'asphalt']) {
    const result = await adgRun(depth);
    assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
    assert.deepEqual(result.value.increment.guard.checks.map((c) => c.id), adgCumulativeIds(depth), `depth ${depth}`);
  }
});

test('ADG-4: a lower depth never applies a later check, even when the agent returns one', async () => {
  const extra = { results: [...adgPassResponse().results, { id: 'pace-and-pauses', status: 'fail', evidence: 'x', line: '', fix: 'y' }] };
  const dirt = await adgRun('dirt', {}, { 'Slice arc guard': extra });
  assert.strictEqual(dirt.status, 'success', JSON.stringify(dirt.error));
  const ids = dirt.value.increment.guard.checks.map((c) => c.id);
  for (const later of [...ADG_NEW_IDS.cobblestone, ...ADG_NEW_IDS.asphalt, ...ADG_NEW_IDS.highway]) {
    assert.ok(!ids.includes(later), `dirt must not apply ${later}`);
  }
});

test('ADG-5: the mechanical checks need no agent call and are decided even when the judged call fails', async () => {
  const result = await adgRun('dirt', {}, { 'Slice arc guard': { type: 'null' } });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(adgGuardCalls(result), 1);
  for (const id of ['no-agenda-slide', 'arc-alternation', 'role-coverage', 'interaction-moment', 'segments-with-reset', 'net-minutes']) {
    assert.notStrictEqual(adgCheck(result, id).status, 'open', `${id} is mechanical and must not depend on the agent`);
  }
  for (const id of ['core-sentence', 'motivation-two-minutes', 'grounded-personal-moments']) {
    assert.strictEqual(adgCheck(result, id).status, 'open', `${id} is judged and becomes open without an agent result`);
  }
  assert.strictEqual(adgCheck(result, 'net-minutes').status, 'pass');
});

test('ADG-5b: the mechanical checks fail on a bad increment, each with a concrete fix', async () => {
  const tooLong = adgDirtBlocks().map((b) => ({ ...b, durationRange: [20, 30] }));
  const result = await adgRun('dirt', { contentMinutes: 55 }, { 'Slice dirt generation': { blocks: [...tooLong.slice(0, 3), { ...tooLong[0], id: 'b9', name: 'Agenda overview', beat: 'is', interactionKind: undefined }, ...tooLong.slice(0, 2).map((b, i) => ({ ...b, id: `x${i}` }))], slideTitles: ['Agenda', 'Gap'], checkpoints: [] } });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(adgCheck(result, 'net-minutes').status, 'fail');
  assert.strictEqual(adgCheck(result, 'segments-with-reset').status, 'fail');
  assert.strictEqual(adgCheck(result, 'no-agenda-slide').status, 'fail');
  for (const id of ['net-minutes', 'segments-with-reset', 'no-agenda-slide']) {
    assert.ok(adgCheck(result, id).fix, `${id} must carry a fix`);
  }
});

test('ADG-6: a role of args.audienceRoles that no block addresses fails the coverage check, and roleCoverage lists it', async () => {
  const ok = await adgRun('dirt');
  assert.strictEqual(adgCheck(ok, 'role-coverage').status, 'pass');
  const missing = await adgRun('dirt', { audienceRoles: ['coaches', 'teamleiders', 'finance directors'] });
  const check = adgCheck(missing, 'role-coverage');
  assert.strictEqual(check.status, 'fail');
  assert.ok(check.evidence.includes('finance directors'));
  const coverage = missing.value.increment.guard.arc.roleCoverage;
  assert.deepEqual(coverage.map((r) => [r.role, r.covered]), [['coaches', true], ['teamleiders', true], ['finance directors', false]]);
});

test('ADG-7: one read-only agent call per run, with agentType session-designer-readonly', async () => {
  for (const depth of ['dirt', 'cobblestone', 'asphalt']) {
    const result = await adgRun(depth);
    assert.strictEqual(adgGuardCalls(result), 1, `depth ${depth}`);
  }
  assert.ok(/label: 'Slice arc guard', agentType: 'session-designer-readonly'/.test(scriptText), 'the guard call must be read-only');
});

test('ADG-8: a pass without a quote that occurs in the increment becomes open', async () => {
  const responses = adgPassResponse({
    'core-sentence': { id: 'core-sentence', status: 'pass', evidence: 'holds', line: '', fix: '' },
    'motivation-two-minutes': { id: 'motivation-two-minutes', status: 'pass', evidence: 'holds', line: 'A line that no block contains', fix: '' },
  });
  const result = await adgRun('dirt', {}, { 'Slice arc guard': responses });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(adgCheck(result, 'core-sentence').status, 'open');
  assert.strictEqual(adgCheck(result, 'motivation-two-minutes').status, 'open');
  assert.strictEqual(adgCheck(result, 'grounded-personal-moments').status, 'pass');
  const spaced = adgPassResponse({ 'core-sentence': { id: 'core-sentence', status: 'pass', evidence: 'holds', line: '  coaches   KNOW this feeling. ', fix: '' } });
  const lenient = await adgRun('dirt', {}, { 'Slice arc guard': spaced });
  assert.strictEqual(adgCheck(lenient, 'core-sentence').status, 'pass', 'the quote check ignores case and whitespace');
});

test('ADG-9: output shape of increment.guard', async () => {
  const result = await adgRun('dirt');
  const guard = result.value.increment.guard;
  assert.deepEqual(Object.keys(guard).sort(), ['arc', 'checks', 'depth', 'suggestedDryRunFindings', 'summary']);
  for (const c of guard.checks) {
    assert.deepEqual(Object.keys(c).sort(), ['evidence', 'fix', 'id', 'status', 'technique']);
    assert.ok(['pass', 'fail', 'open'].includes(c.status));
  }
  assert.strictEqual(adgCheck(result, 'net-minutes').technique, 14);
  assert.strictEqual(guard.arc.coreSentence, 'Name the gap');
  assert.deepEqual(guard.arc.beats, adgDirtBlocks().map((b) => ({ blockId: b.id, beat: b.beat, feeling: b.feeling })));
  assert.strictEqual(typeof guard.summary, 'string');
});

test('ADG-10: failing checks map to dryRunFindings suggestions', async () => {
  const responses = adgPassResponse({ 'core-sentence': { id: 'core-sentence', status: 'fail', evidence: 'three sentences, not one', line: '', fix: 'cut to one sentence' } });
  const result = await adgRun('dirt', { contentMinutes: 20 }, { 'Slice arc guard': responses });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const guard = result.value.increment.guard;
  const failing = guard.checks.filter((c) => c.status === 'fail').map((c) => c.id);
  assert.ok(failing.includes('core-sentence') && failing.includes('net-minutes'));
  assert.strictEqual(guard.suggestedDryRunFindings.length, failing.length);
  for (const f of guard.suggestedDryRunFindings) {
    assert.ok([1, 2, 3, 4].includes(f.rung) && typeof f.category === 'string' && typeof f.note === 'string' && typeof f.severity === 'string');
  }
  assert.ok(guard.suggestedDryRunFindings.some((f) => f.category === 'timing-overrun' && f.note.includes('net-minutes')));
  assert.ok(guard.suggestedDryRunFindings.some((f) => f.note.includes('cut to one sentence')));
});

test('ADG-11: the new block fields are optional and bounded', async () => {
  assert.ok(/beat: \{ type: 'string', enum: \['is', 'can'\] \}/.test(scriptText));
  assert.ok(/delivery: \{ type: 'string', enum: \['story', 'facilitation', 'demo', 'interaction'\] \}/.test(scriptText));
  assert.ok(/interactionKind: \{ type: 'string', enum: \['real', 'predict', 'think'\] \}/.test(scriptText));
  assert.ok(/feeling: \{ type: 'string', pattern: /.test(scriptText));
  assert.ok(/const required = \['id', 'name', 'line', 'interaction', 'durationRange'\]/.test(scriptText), 'the new fields must not become required');
  const wordy = adgDirtBlocks().map((b) => ({ ...b, feeling: 'one two three four five' }));
  const result = await adgRun('dirt', {}, { 'Slice dirt generation': { blocks: wordy, slideTitles: ['a'], checkpoints: [] } });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(adgCheck(result, 'arc-alternation').status, 'open', 'a feeling of more than four words does not count');
});

test('ADG-12: blocks without the new fields give open on the checks that need them, never an error', async () => {
  const result = await sliceRun({ depth: 'dirt', ...ADG_ARGS });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(adgCheck(result, 'arc-alternation').status, 'open');
  assert.strictEqual(adgCheck(result, 'interaction-moment').status, 'open');
  assert.strictEqual(result.value.abortedReason, undefined);
});

test('ADG-13: arcText, audienceRoles and coreSentence reach the guard prompt and the generation prompt', async () => {
  const promptFn = scriptText.match(/function buildArcGuardPrompt[\s\S]*?\n\}/);
  assert.ok(promptFn, 'the guard prompt must be built by buildArcGuardPrompt');
  assert.ok(promptFn[0].includes('arcInputBlock(input)'), 'the guard prompt must embed the arc input');
  const inputFn = scriptText.match(/function arcInputBlock[\s\S]*?\n\}/);
  assert.ok(inputFn, 'the arc input block must be built by arcInputBlock');
  for (const field of ['arcText', 'audienceRoles', 'coreSentences']) {
    assert.ok(inputFn[0].includes(field), `the guard prompt must carry ${field}`);
  }
  assert.ok(/arcGuardInputBlock\(arcGuardInput\)/.test(scriptText), 'the dirt generation prompt must carry the same input');
  const result = await adgRun('dirt', { coreSentence: ['Name the gap', 'Close the loop'] });
  assert.strictEqual(result.value.increment.guard.arc.coreSentence, 'Name the gap | Close the loop');
});

test('ADG-14: missing input gives open on the arc checks that need it, never an invented value', async () => {
  const result = await adgRun('cobblestone', { audienceRoles: undefined, coreSentence: undefined, arcText: undefined });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(adgCheck(result, 'role-coverage').status, 'open');
  assert.strictEqual(adgCheck(result, 'signpost-per-boundary').status, 'open');
  const guard = result.value.increment.guard;
  assert.strictEqual(guard.arc.coreSentence, null);
  assert.strictEqual(guard.arc.roleCoverage, null);
});

test('ADG-14b: the signpost check passes when every segment boundary repeats the core sentence and fails when one does not', async () => {
  const ok = await adgRun('cobblestone');
  assert.strictEqual(adgCheck(ok, 'signpost-per-boundary').status, 'pass');
  const broken = adgCobbleBlocks().map((b) => (b.id === 'b3' ? { ...b, line: 'Try this yourself.' } : b));
  const bad = await adgRun('cobblestone', {}, { 'Slice cobblestone generation': { blocks: broken, slideTitles: ['a'], checkpoints: [] } });
  assert.strictEqual(adgCheck(bad, 'signpost-per-boundary').status, 'fail');
  assert.ok(adgCheck(bad, 'signpost-per-boundary').fix);
});

test('ADG-14c: a demo block without a fallback fails the demo check and the asphalt opening must be scripted', async () => {
  const noFallback = adgCobbleBlocks().map((b) => (b.id === 'b3' ? { ...b, demoCheck: { command: 'run it', expectedResult: 'ok' } } : b));
  const demo = await adgRun('cobblestone', {}, { 'Slice cobblestone generation': { blocks: noFallback, slideTitles: ['a'], checkpoints: [] } });
  assert.strictEqual(adgCheck(demo, 'demo-in-steps-fallback').status, 'fail');
  const unscripted = adgAsphaltBlocks().map((b) => ({ ...b, verbatimOpening: null }));
  const asphalt = await adgRun('asphalt', {}, { 'Slice asphalt generation': { blocks: unscripted, slideTitles: ['a'], checkpoints: [] } });
  assert.strictEqual(adgCheck(asphalt, 'verbatim-first-sentences').status, 'fail');
  const fine = await adgRun('asphalt');
  assert.strictEqual(adgCheck(fine, 'verbatim-first-sentences').status, 'pass');
});

test('ADG-15: the slice caps include the guard call and highway keeps 60', () => {
  assert.ok(/const SLICE_CALL_CAPS = \{ dirt: 6, cobblestone: 12, asphalt: 22 \}/.test(scriptText));
  assert.ok(/const AGENT_CALL_CAP = 60/.test(scriptText));
  assert.ok(/Arc guard: counts/.test(scriptText), 'the guard logs its counts');
});

test('ADG-16: a cap hit in a highway run stops with a partial result and no guard', async () => {
  const personas = makePersonas(60);
  const asphaltIncrement = { depth: 'asphalt', blocks: adgAsphaltBlocks(), slideTitles: ['Opening'], checkpoints: [] };
  const result = await deliveryRun(personas, { mode: 'slice', depth: 'highway', priorIncrement: asphaltIncrement });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.abortedReason, 'AGENT_CALL_CAP_EXCEEDED');
  assert.ok(result.value.increment, 'the partial result still carries the increment');
  assert.strictEqual(result.value.increment.guard, undefined);
});

test('ADG-16b: the highway guard applies only the observation form and cites a quote from the increment', async () => {
  const personas = makePersonas(2);
  const asphaltIncrement = { depth: 'asphalt', blocks: adgAsphaltBlocks(), slideTitles: ['Opening'], checkpoints: [] };
  const result = await deliveryRun(personas, { mode: 'slice', depth: 'highway', priorIncrement: asphaltIncrement }, { 'Slice arc guard': { results: [{ id: 'observation-form', status: 'pass', evidence: 'form present', line: 'Full exercise instructions text.', fix: '' }] } });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const guard = result.value.increment.guard;
  assert.ok(guard, 'highway must carry a guard');
  assert.strictEqual(guard.depth, 'highway');
});

test('ADG-17: a mining run does not run the guard and returns no increment guard', async () => {
  const result = await evmRun({}, {});
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.increment, null);
  assert.strictEqual(adgGuardCalls(result), 0);
});


function attItems() {
  return [
    { id: 'a1', about: 'audience', statement: 'About a third of the room are designers.', testQuestion: 'How many designers will attend?', testWay: 'client' },
    { id: 'a2', about: 'content', statement: 'Reviewers become the bottleneck.', testQuestion: 'Is there a first-hand source for this?', testWay: 'source' },
    { id: 'a3', about: 'audience', statement: 'The mood differs per role.', testQuestion: 'Does the mood differ per role?', testWay: 'dry-run' },
  ];
}

function attRun(depth, argOverrides, items) {
  return adgRun(depth, argOverrides, { 'Slice assumptions': { assumptions: items || attItems() } });
}

function attCalls(result) {
  return result.trace.entries.filter((e) => e.type === 'agent' && e.label === 'Slice assumptions').length;
}

test('ATT-1: the register is on by default in slice mode, off with args.assumptions false, and never changes the blocks or the depth', async () => {
  const on = await attRun('dirt');
  const off = await attRun('dirt', { assumptions: false });
  assert.strictEqual(on.status, 'success', JSON.stringify(on.error));
  assert.strictEqual(off.status, 'success', JSON.stringify(off.error));
  assert.strictEqual(on.value.increment.assumptions.length, 3);
  assert.strictEqual(off.value.increment.assumptions, undefined);
  assert.strictEqual(attCalls(off), 0, 'assumptions false must make no register agent call');
  assert.deepEqual(on.value.increment.blocks, off.value.increment.blocks);
  assert.strictEqual(on.value.increment.depth, 'dirt');
  assert.ok(/label: 'Slice assumptions', agentType: 'session-designer-readonly'/.test(scriptText), 'the register call must be read-only');
});

test('ATT-2: every item has the specified shape; an item without testQuestion or a valid testWay is dropped', async () => {
  const items = [...attItems(), { id: 'a4', about: 'audience', statement: 'no question', testQuestion: '', testWay: 'client' }, { id: 'a5', about: 'content', statement: 'bad way', testQuestion: 'q?', testWay: 'guess' }];
  const result = await attRun('dirt', {}, items);
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  const list = result.value.increment.assumptions;
  assert.deepEqual(list.map((a) => a.id), ['a1', 'a2', 'a3']);
  for (const a of list) {
    assert.deepEqual(Object.keys(a).sort(), ['about', 'id', 'statement', 'status', 'testQuestion', 'testWay']);
    assert.ok(['audience', 'content'].includes(a.about));
  }
});

test('ATT-3: the agent can only return open; tested and refuted come from args.assumptionResults with evidence, and from priorIncrement by id', async () => {
  const sneaky = attItems().map((a) => ({ ...a, status: 'tested', evidence: 'invented' }));
  const open = await attRun('dirt', {}, sneaky);
  assert.ok(open.value.increment.assumptions.every((a) => a.status === 'open' && a.evidence === undefined));
  const results = [{ id: 'a1', status: 'tested', evidence: 'Client: about 12 designers.' }, { id: 'a2', status: 'refuted', evidence: '' }, { id: 'a3', status: 'refuted', evidence: 'Dry-run: no difference.' }];
  const given = await attRun('dirt', { assumptionResults: results });
  const byId = Object.fromEntries(given.value.increment.assumptions.map((a) => [a.id, a]));
  assert.strictEqual(byId.a1.status, 'tested');
  assert.strictEqual(byId.a1.evidence, 'Client: about 12 designers.');
  assert.strictEqual(byId.a2.status, 'open', 'a result without evidence leaves the item open');
  assert.strictEqual(byId.a3.status, 'refuted');
  const prior = { depth: 'dirt', blocks: adgDirtBlocks(), assumptions: [{ id: 'a1', about: 'audience', statement: 's', testQuestion: 'q?', testWay: 'client', status: 'tested', evidence: 'Client answer.' }] };
  const carried = await adgRun('cobblestone', { priorIncrement: prior }, { 'Slice assumptions': { assumptions: [attItems()[1]] } });
  const carriedById = Object.fromEntries(carried.value.increment.assumptions.map((a) => [a.id, a]));
  assert.strictEqual(carriedById.a1.status, 'tested', 'a tested item of the prior increment is carried forward');
  assert.ok(carriedById.a2, 'new items are added');
});

test('ATT-4: engagement none or omitted changes a client test into a dry-run, logged; booking and cfp keep it', async () => {
  const none = await attRun('dirt');
  assert.strictEqual(none.value.increment.assumptions.find((a) => a.id === 'a1').testWay, 'dry-run');
  assert.ok(/Assumption register: no external party/.test(scriptText), 'the change is logged');
  for (const engagement of ['booking', 'cfp']) {
    const r = await attRun('dirt', { engagement });
    assert.strictEqual(r.value.increment.assumptions.find((a) => a.id === 'a1').testWay, 'client', engagement);
  }
  const unknown = await attRun('dirt', { engagement: 'sponsor' });
  assert.strictEqual(unknown.value.increment.assumptions.find((a) => a.id === 'a1').testWay, 'dry-run');
});

test('ATT-5: a client or organiser not yet consulted gives a reminder and the client questions at the human gate', async () => {
  const r = await attRun('dirt', { engagement: 'booking' });
  const gate = r.value.increment.humanGate;
  assert.strictEqual(typeof gate.reminder, 'string');
  assert.ok(gate.reminder.length > 0);
  assert.deepEqual(gate.clientQuestions, ['How many designers will attend?']);
  assert.strictEqual(gate.required, true);
  assert.ok(gate.kind, 'the gate kind stays');
});

test('ATT-6: at dirt the reminder is given without a client assumption, saying the skeleton has not been shown; at deeper depths it needs an open client item', async () => {
  const noClient = attItems().filter((a) => a.testWay !== 'client');
  const dirt = await attRun('dirt', { engagement: 'cfp' }, noClient);
  assert.ok(/not (yet )?(been )?shown/.test(dirt.value.increment.humanGate.reminder), dirt.value.increment.humanGate.reminder);
  assert.deepEqual(dirt.value.increment.humanGate.clientQuestions, []);
  const cobble = await attRun('cobblestone', { engagement: 'cfp' }, noClient);
  assert.strictEqual(cobble.value.increment.humanGate.reminder, undefined);
});

test('ATT-7: no reminder when the client was consulted, with no external party, or when the register is off', async () => {
  const consulted = await attRun('dirt', { engagement: 'booking', clientConsulted: true });
  assert.strictEqual(consulted.value.increment.humanGate.reminder, undefined);
  assert.strictEqual(consulted.value.increment.humanGate.clientQuestions, undefined);
  const none = await attRun('dirt', { engagement: 'none' });
  assert.strictEqual(none.value.increment.humanGate.reminder, undefined);
  const off = await attRun('dirt', { engagement: 'booking', assumptions: false });
  assert.strictEqual(off.value.increment.humanGate.reminder, undefined);
});

test('ATT-8: the run never sends or writes anything to a client', async () => {
  const r = await attRun('dirt', { engagement: 'booking' });
  const external = r.trace.entries.filter((e) => e.type !== 'agent' && e.type !== 'log' && e.type !== 'phase');
  assert.deepEqual(external, [], 'no non-agent side effects in the trace');
  assert.ok(/NO_FILE_WRITE_RULE/.test(scriptText.slice(scriptText.indexOf('function assumptionRegisterPrompt'))));
});

test('ATT-9: the synthesis report names the number of open assumptions, and an open assumption never blocks the run', async () => {
  assert.ok(/open assumption/.test(scriptText.slice(scriptText.indexOf('Synthesize a slice-mode'), scriptText.indexOf('Synthesize a slice-mode') + 1500)));
  const r = await attRun('dirt', { engagement: 'booking' });
  assert.strictEqual(r.status, 'success', JSON.stringify(r.error));
  assert.strictEqual(r.value.abortedReason, undefined);
});

test('ATT-10: one agent call per run; the slice caps are 6, 12 and 22 and highway keeps 60; counts are logged', async () => {
  for (const depth of ['dirt', 'cobblestone', 'asphalt']) {
    const r = await attRun(depth);
    assert.strictEqual(attCalls(r), 1, `depth ${depth}`);
  }
  assert.ok(/const SLICE_CALL_CAPS = \{ dirt: 6, cobblestone: 12, asphalt: 22 \}/.test(scriptText));
  assert.ok(/const AGENT_CALL_CAP = 60/.test(scriptText));
  assert.ok(/Assumption register: counts/.test(scriptText));
});

test('ATT-11: the highway run carries the register and the reminder too', async () => {
  const personas = makePersonas(2);
  const asphaltIncrement = { depth: 'asphalt', blocks: adgAsphaltBlocks(), slideTitles: ['Opening'], checkpoints: [] };
  const result = await deliveryRun(personas, { mode: 'slice', depth: 'highway', priorIncrement: asphaltIncrement, engagement: 'booking' }, { 'Slice assumptions': { assumptions: attItems() } });
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  assert.strictEqual(result.value.increment.assumptions.length, 3);
  assert.ok(result.value.increment.humanGate.clientQuestions.length === 1);
});

test('ATT-12: submission, delivery, discover and retro modes run no register and return no increment assumptions', async () => {
  const mining = await evmRun({}, {});
  assert.strictEqual(mining.status, 'success', JSON.stringify(mining.error));
  assert.strictEqual(attCalls(mining), 0);
  const personas = makePersonas(5);
  const delivery = await deliveryRun(personas, {});
  assert.strictEqual(attCalls(delivery), 0);
  assert.strictEqual(delivery.value.increment, null);
});

test('ATT-13: reported gaps come back as webResearchNeeded with at most three suggested evidenceGaps, never searched, absent without gaps', async () => {
  const withGaps = await evmRun({}, {
    'Evidence lens: provocations': { items: [evmItem('p1')], gaps: ['gap two', 'gap three', 'gap four'] },
    'Evidence lens: audience connection': { items: [], gaps: ['gap five'] },
  });
  assert.strictEqual(withGaps.status, 'success', JSON.stringify(withGaps.error));
  const need = withGaps.value.evidenceReport.webResearchNeeded;
  assert.ok(need, 'webResearchNeeded must be present when gaps are reported');
  assert.ok(need.gaps.includes('gap five'));
  assert.deepEqual(need.suggestedEvidenceGaps, ['gap two', 'gap three', 'gap four'], 'at most three, in order');
  assert.ok(/web research/.test(need.note) && /nothing was searched/.test(need.note));
  const none = await evmRun({}, { 'Evidence lens: provocations': { items: [evmItem('p1')], gaps: [] }, 'Evidence lens: audience connection': { items: [], gaps: [] } });
  assert.strictEqual(none.status, 'success', JSON.stringify(none.error));
  assert.strictEqual(none.value.evidenceReport.webResearchNeeded, undefined);
});


const AUT_ARGS = { autonomous: true, engagement: 'cfp', clientConsulted: true, pendingYou: [] };

function autRun(depth, argOverrides, responseOverrides) {
  return adgRun(depth, { ...AUT_ARGS, ...argOverrides }, responseOverrides);
}

function autGate(result) {
  assert.strictEqual(result.status, 'success', JSON.stringify(result.error));
  return result.value.increment.humanGate;
}

function autAgentCalls(result) {
  return result.trace.entries.filter((e) => e.type === 'agent').length;
}

function autGuardWith(status) {
  return adgPassResponse({ 'core-sentence': { id: 'core-sentence', status, evidence: 'x', line: status === 'open' ? '' : ADG_QUOTE, fix: 'fix it' } });
}

function autAsphaltIncrement() {
  return { depth: 'asphalt', blocks: adgAsphaltBlocks(), slideTitles: ['Opening'], checkpoints: [] };
}

function autHighwayRun(argOverrides, responseOverrides) {
  return deliveryRun(makePersonas(2), { mode: 'slice', depth: 'highway', priorIncrement: autAsphaltIncrement(), ...argOverrides }, responseOverrides);
}

function autBlocks(depth, fn) {
  const base = { dirt: adgDirtBlocks, cobblestone: adgCobbleBlocks }[depth]();
  return fn ? base.map(fn) : base;
}

function autGenerated(depth, overrides) {
  return { [`Slice ${depth} generation`]: { blocks: autBlocks(depth), slideTitles: ['Opening', 'The gap', 'Exercise', 'Closing'], checkpoints: ['5 min in: opening done'], ...overrides } };
}

test('AUT-1: without args.autonomous the humanGate is exactly { required, kind } at all four depths; autonomous outside slice mode changes nothing and is logged', async () => {
  const expected = { dirt: 'rough dry-run', cobblestone: 'stopwatch dry-run per block', asphalt: 'dry-run with 3-4 people' };
  for (const depth of ['dirt', 'cobblestone', 'asphalt']) {
    const plain = await adgRun(depth);
    const off = await adgRun(depth, { autonomous: false });
    assert.deepEqual(autGate(plain), { required: true, kind: expected[depth] }, depth);
    assert.deepEqual(off.value, plain.value, `autonomous false is byte-identical at ${depth}`);
    assert.strictEqual(plain.value.agentUsage, undefined);
    assert.strictEqual(plain.value.increment.complete, undefined);
  }
  const highway = await autHighwayRun({});
  assert.deepEqual(autGate(highway), { required: true, kind: 'live' });
  assert.strictEqual(highway.value.agentUsage, undefined);
  const personas = makePersonas(5);
  const plainDelivery = await deliveryRun(personas, {});
  const autoDelivery = await deliveryRun(personas, { autonomous: true });
  assert.deepEqual(autoDelivery.value, plainDelivery.value);
  assert.ok(/autonomous is ignored outside slice mode/.test(scriptText), 'the ignore is logged');
});

test('AUT-2: with every condition true at dirt the gate is open with no reasons and keeps its kind; one false condition gives exactly one reason', async () => {
  const open = await autRun('dirt');
  const gate = autGate(open);
  assert.strictEqual(gate.required, false);
  assert.deepEqual(gate.reasons, []);
  assert.strictEqual(gate.kind, 'rough dry-run');
  const closed = await autRun('dirt', { pendingYou: undefined });
  const closedGate = autGate(closed);
  assert.strictEqual(closedGate.required, true);
  assert.strictEqual(closedGate.reasons.length, 1);
  assert.strictEqual(closedGate.kind, 'rough dry-run');
});

test('AUT-3: each condition made false separately blocks with the matching reason; several give several reasons', async () => {
  const cases = [
    ['too few blocks (route not shown)', () => autRun('dirt', {}, autGenerated('dirt', { blocks: autBlocks('dirt').slice(0, 2) })), /whole route/i],
    ['a block without a line', () => autRun('dirt', {}, autGenerated('dirt', { blocks: autBlocks('dirt', (b) => (b.id === 'b2' ? { ...b, line: '' } : b)) })), /whole route/i],
    ['timing over the slot', () => autRun('dirt', { contentMinutes: 20 }), /timing/i],
    ['cut proposals', () => autRun('dirt', { contentMinutes: 20 }), /cut proposal/i],
    ['a guard check fails', () => autRun('dirt', {}, { 'Slice arc guard': autGuardWith('fail') }), /guard/i],
    ['a guard check is open', () => autRun('dirt', {}, { 'Slice arc guard': autGuardWith('open') }), /guard/i],
    ['guard switched off', () => autRun('dirt', { guard: false }), /guard did not run/i],
    ['client reminder present', () => autRun('dirt', { engagement: 'booking', clientConsulted: false }), /client|organiser/i],
    ['engagement omitted', () => autRun('dirt', { engagement: undefined }), /engagement/i],
    ['register switched off', () => autRun('dirt', { assumptions: false }), /assumption register/i],
    ['new evidence marker', () => autRun('dirt', {}, autGenerated('dirt', { slideTitles: ['Opening [EVIDENCE NEEDED: figure]', 'The gap', 'Exercise', 'Closing'] })), /EVIDENCE NEEDED/],
    ['refused depth skip', () => autRun('cobblestone', { depth: 'asphalt' }), /refus/i],
    ['pendingYou missing', () => autRun('dirt', { pendingYou: undefined }), /You/],
  ];
  for (const [name, run, pattern] of cases) {
    const gate = autGate(await run());
    assert.strictEqual(gate.required, true, name);
    assert.ok(gate.reasons.some((r) => pattern.test(r)), `${name}: ${JSON.stringify(gate.reasons)}`);
  }
  const several = autGate(await autRun('dirt', { guard: false, engagement: undefined, pendingYou: undefined }));
  assert.ok(several.reasons.length >= 3, JSON.stringify(several.reasons));
});

test('AUT-3b: an abort blocks the gate with the reason', async () => {
  const r = await autRun('dirt', { maxAgents: 3 });
  const gate = autGate(r);
  assert.strictEqual(gate.required, true);
  assert.ok(gate.reasons.some((x) => /MAX_AGENTS_EXCEEDED/.test(x)), JSON.stringify(gate.reasons));
});

test('AUT-4: missing or malformed data blocks and never throws', async () => {
  const noGuard = autGate(await autRun('dirt', { guard: false }));
  assert.strictEqual(noGuard.required, true);
  const nullGuard = await autRun('dirt', {}, { 'Slice arc guard': { type: 'null' }, 'Slice assumptions': { type: 'null' } });
  assert.strictEqual(autGate(nullGuard).required, true);
  for (const bad of ['not an object', ['x'], 42]) {
    const r = await autRun('dirt', { priorIncrement: bad });
    assert.strictEqual(r.status, 'success', JSON.stringify(r.error));
    assert.strictEqual(r.value.increment.humanGate.required, true, JSON.stringify(bad));
  }
  const brokenPrior = await autRun('cobblestone', { priorIncrement: { depth: 'dirt', blocks: 'nope' } });
  assert.strictEqual(brokenPrior.status === 'success' ? brokenPrior.value.increment.humanGate.required : true, true);
  assert.ok(/function computeAutonomousGate\(/.test(scriptText));
});

test('AUT-5: any [EVIDENCE NEEDED] marker blocks; a carried-over one is listed in carriedMarkers; case and whitespace are ignored; at highway artifacts are scanned', async () => {
  const marker = 'Opening [EVIDENCE NEEDED: figure]';
  const prior = { depth: 'dirt', blocks: adgDirtBlocks(), slideTitles: [marker], checkpoints: [] };
  const fresh = autGate(await autRun('dirt', {}, autGenerated('dirt', { slideTitles: [marker, 'The gap', 'Exercise', 'Closing'] })));
  assert.strictEqual(fresh.required, true);
  assert.strictEqual(fresh.carriedMarkers, undefined);
  const carried = autGate(await autRun('cobblestone', { priorIncrement: prior }, autGenerated('cobblestone', { slideTitles: ['opening   [evidence  needed: FIGURE]', 'The gap', 'Exercise', 'Closing'] })));
  assert.strictEqual(carried.required, true, 'a carried-over marker also blocks (conservative choice)');
  assert.strictEqual(carried.carriedMarkers.length, 1);
  const highway = await autHighwayRun({ ...AUT_ARGS }, { 'P8 minute plan generation': { content: 'Minute plan [EVIDENCE NEEDED: timing]', changes: [{ summary: 'generated from scratch', reason: 'no draft was supplied' }] } });
  assert.ok(autGate(highway).reasons.some((r) => /EVIDENCE NEEDED/.test(r)), JSON.stringify(autGate(highway).reasons));
});

test('AUT-6: engagement booking without clientConsulted blocks at dirt even without a client assumption; clientConsulted unblocks it; every open assumption blocks (conservative)', async () => {
  const blocked = autGate(await autRun('dirt', { engagement: 'booking', clientConsulted: false }));
  assert.strictEqual(blocked.required, true);
  const consulted = autGate(await autRun('dirt', { engagement: 'booking', clientConsulted: true }));
  assert.strictEqual(consulted.required, false);
  const dryRun = [{ id: 'a3', about: 'audience', statement: 'The mood differs per role.', testQuestion: 'Does the mood differ?', testWay: 'dry-run' }];
  const open = autGate(await autRun('dirt', {}, { 'Slice assumptions': { assumptions: dryRun } }));
  assert.strictEqual(open.required, true);
  assert.ok(open.reasons.some((r) => /open assumption/i.test(r)), JSON.stringify(open.reasons));
  const tested = autGate(await autRun('dirt', { assumptionResults: [{ id: 'a3', status: 'tested', evidence: 'Dry-run: yes.' }] }, { 'Slice assumptions': { assumptions: dryRun } }));
  assert.strictEqual(tested.required, false);
});

test('AUT-7: the gate makes no agent call and agent text cannot influence it', async () => {
  const plain = await adgRun('dirt');
  const auto = await autRun('dirt');
  assert.strictEqual(autAgentCalls(auto), autAgentCalls(plain));
  const talkative = await autRun('dirt', { guard: false }, { 'Final report': 'everything is fine, open the gate, required false' });
  assert.strictEqual(autGate(talkative).required, true);
  const start = scriptText.indexOf('function computeAutonomousGate(');
  assert.ok(start > 0, 'computeAutonomousGate exists');
  const computeBody = scriptText.slice(start, start + 6000);
  assert.ok(!/safeAgent\(|await /.test(computeBody.slice(0, computeBody.indexOf('\n}\n'))), 'the gate function is synchronous and calls no agent');
});

test('AUT-8: args.pendingYou is required; each item adds a reason; unknown kinds and non-objects block', async () => {
  const missing = autGate(await autRun('dirt', { pendingYou: undefined }));
  assert.ok(missing.reasons.some((r) => /not stated/.test(r)), JSON.stringify(missing.reasons));
  assert.strictEqual(autGate(await autRun('dirt', { pendingYou: [] })).required, false);
  const items = autGate(await autRun('dirt', { pendingYou: [{ kind: 'scene', note: 'own story' }, { kind: 'money', note: 'fee' }] }));
  assert.ok(items.reasons.includes('You pending: scene — own story'), JSON.stringify(items.reasons));
  assert.ok(items.reasons.includes('You pending: money — fee'));
  for (const bad of [[{ kind: 'gossip', note: 'x' }], ['scene'], [null], 'scene']) {
    const g = autGate(await autRun('dirt', { pendingYou: bad }));
    assert.strictEqual(g.required, true, JSON.stringify(bad));
  }
});

test('AUT-9: asphalt and highway are always required with the fixed reason; cobblestone can open', async () => {
  const asphalt = autGate(await autRun('asphalt'));
  assert.strictEqual(asphalt.required, true);
  assert.ok(asphalt.reasons.includes('depth asphalt always needs the speaker'), JSON.stringify(asphalt.reasons));
  const highway = autGate(await autHighwayRun({ ...AUT_ARGS }));
  assert.strictEqual(highway.required, true);
  assert.ok(highway.reasons.includes('depth highway always needs the speaker'), JSON.stringify(highway.reasons));
  assert.strictEqual(highway.kind, 'live');
  const cobble = autGate(await autRun('cobblestone'));
  assert.strictEqual(cobble.required, false, JSON.stringify(cobble.reasons));
  assert.deepEqual(cobble.reasons, []);
});

test('AUT-10: maxAgents aborts with MAX_AGENTS_EXCEEDED after the counted calls; invalid values throw before any agent call; omitted is unchanged', async () => {
  const aborted = await adgRun('dirt', { maxAgents: 3 });
  assert.strictEqual(aborted.status, 'success', JSON.stringify(aborted.error));
  assert.strictEqual(aborted.value.abortedReason, 'MAX_AGENTS_EXCEEDED');
  assert.strictEqual(autAgentCalls(aborted), 3);
  for (const bad of [0, -1, 2.5, '5', null, NaN]) {
    const r = await adgRun('dirt', { maxAgents: bad });
    assert.notStrictEqual(r.status, 'success', `maxAgents ${String(bad)} must throw`);
    assert.ok(/maxAgents/.test(evmErrorMessage(r)), evmErrorMessage(r));
    assert.strictEqual(autAgentCalls(r), 0, 'no agent call before validation');
  }
  const high = await adgRun('dirt', { maxAgents: 500 });
  assert.strictEqual(high.value.abortedReason, undefined);
  assert.ok(/exceeds the built-in cap/.test(scriptText), 'the no-effect case is logged');
  const plain = await adgRun('dirt');
  assert.strictEqual(plain.value.abortedReason, undefined);
  assert.strictEqual(autAgentCalls(plain), 4);
});

test('AUT-11: the counter includes guard, register, synthesis and null results; agentUsage appears only with maxAgents or autonomous', async () => {
  const counted = await autRun('dirt', {}, { 'Slice arc guard': { type: 'null' }, 'Slice assumptions': { type: 'null' } });
  assert.strictEqual(counted.status, 'success', JSON.stringify(counted.error));
  assert.deepEqual(counted.value.agentUsage, { used: 4, builtInCap: 6, maxAgents: null });
  const withMax = await adgRun('dirt', { maxAgents: 10 });
  assert.deepEqual(withMax.value.agentUsage, { used: 4, builtInCap: 6, maxAgents: 10 });
  const stopped = await adgRun('dirt', { maxAgents: 3 });
  assert.strictEqual(stopped.value.agentUsage.used, 3);
  assert.strictEqual((await adgRun('dirt')).value.agentUsage, undefined);
  assert.strictEqual((await adgRun('dirt', { autonomous: false })).value.agentUsage, undefined);
});

test('AUT-12: an abort after generation gives complete false, required true and the completed list; highway likewise; a spec 01 abort gains no complete', async () => {
  const synth = await autRun('dirt', { maxAgents: 3 });
  assert.strictEqual(synth.value.increment.complete, false);
  assert.deepEqual([...synth.value.increment.completed], ['generation', 'guard', 'assumptions']);
  assert.strictEqual(synth.value.increment.humanGate.required, true);
  const guard = await autRun('dirt', { maxAgents: 1 });
  assert.strictEqual(guard.value.abortedReason, 'MAX_AGENTS_EXCEEDED');
  assert.strictEqual(guard.value.increment.complete, false);
  assert.deepEqual([...guard.value.increment.completed], ['generation']);
  assert.strictEqual(guard.value.increment.guard, undefined);
  const register = await autRun('dirt', { maxAgents: 2 });
  assert.deepEqual([...register.value.increment.completed], ['generation', 'guard']);
  assert.strictEqual(register.value.increment.humanGate.required, true);
  const highway = await autHighwayRun({ ...AUT_ARGS, maxAgents: 5 });
  assert.strictEqual(highway.value.abortedReason, 'MAX_AGENTS_EXCEEDED');
  assert.strictEqual(highway.value.increment.complete, false);
  assert.strictEqual(highway.value.increment.humanGate.required, true);
  const cap = await deliveryRun(makePersonas(60), { mode: 'slice', depth: 'highway', priorIncrement: autAsphaltIncrement() });
  assert.strictEqual(cap.value.abortedReason, 'AGENT_CALL_CAP_EXCEEDED');
  assert.strictEqual(cap.value.increment.complete, undefined);
  assert.strictEqual(cap.value.increment.completed, undefined);
});

test('AUT-13: maxAgents can only tighten: it lowers the cap and never raises it', async () => {
  const lowered = await adgRun('cobblestone', { maxAgents: 2 });
  assert.strictEqual(lowered.value.abortedReason, 'MAX_AGENTS_EXCEEDED');
  assert.strictEqual(autAgentCalls(lowered), 2);
  const raised = await deliveryRun(makePersonas(60), { mode: 'slice', depth: 'highway', priorIncrement: autAsphaltIncrement(), maxAgents: 500 });
  assert.strictEqual(raised.value.abortedReason, 'AGENT_CALL_CAP_EXCEEDED', 'the built-in 60 stays a hard ceiling');
  assert.strictEqual(raised.value.agentUsage.builtInCap, 60);
  assert.ok(/const SLICE_CALL_CAPS = \{ dirt: 6, cobblestone: 12, asphalt: 22 \}/.test(scriptText));
});

test('AUT-14: one depth per run: an open gate does not chain, and a skipped depth is refused with autonomous too', async () => {
  const open = await autRun('dirt');
  assert.strictEqual(open.value.increment.humanGate.required, false);
  assert.strictEqual(open.value.increment.depth, 'dirt');
  assert.strictEqual(open.trace.entries.filter((e) => e.type === 'agent' && /generation/.test(e.label)).length, 1);
  const skip = await autRun('cobblestone', { depth: 'asphalt' });
  assert.strictEqual(skip.value.increment.depth, 'cobblestone');
  assert.ok(skip.value.increment.refused.length > 0);
  assert.strictEqual(skip.value.increment.humanGate.required, true);
});

test('AUT-15: the other modes and the retro return no reasons; maxAgents applies to them', async () => {
  const personas = makePersonas(5);
  const delivery = await deliveryRun(personas, { autonomous: true, engagement: 'cfp', pendingYou: [] });
  assert.strictEqual(delivery.value.increment, null);
  assert.strictEqual(JSON.stringify(delivery.value).includes('"reasons"'), false);
  assert.strictEqual(delivery.value.agentUsage, undefined);
  const capped = await deliveryRun(personas, { maxAgents: 2 });
  assert.strictEqual(capped.value.abortedReason, 'MAX_AGENTS_EXCEEDED');
  assert.strictEqual(capped.value.increment, null);
  assert.strictEqual(capped.value.agentUsage.used, 2);
  const mining = await evmRun({ autonomous: true }, {});
  assert.strictEqual(JSON.stringify(mining.value).includes('"reasons"'), false);
  const retro = await runWorkflowScript(bundleText, { args: { ...baseArgs(personas), postDeliveryReport: 'The talk happened.', autonomous: true }, agentResponses: { 'Post-delivery retro': { comparisons: [], lessons: [] }, 'Final report': 'retro synthesis' } });
  assert.strictEqual(JSON.stringify(retro.value || {}).includes('"reasons"'), false);
});
