import { normalizeCoreSentences } from '../gates/arc-guard';
import type { Env } from '../ports/ports';
import { computeEffectiveSliceDepthIndex, miningText, routeForDryRunFinding, serializeSliceIncrementForHighway } from '../routing/routing';
import { AGENT_CALL_CAP, MINING_DEFAULT_LIBRARY_ROOT, MINING_EXTRA_LENSES, MINING_MAX_GAPS, MINING_PURPOSES, SLICE_CALL_CAPS, SLICE_DEPTH_ORDER } from './constants';
import { p0StructuredText } from './helpers';
import type { Data } from './types';

export function buildInput(env: Env) {
  const { log } = env;
  const args: Data = env.config.args
  const speakerInventory: Data = (args && args.speakerInventory) || null;
  const format: Data = (args && args.format) || 'talk';
  const conferenceName: Data = (args && args.conferenceName) || 'unnamed conference';
  const cfpText: Data = (args && args.cfpText) || null;
  const priorProgrammeText: Data = (args && args.priorProgrammeText) || null;
  const exerciseInstructionsTextArg: Data = args?.exerciseInstructionsText || null;
  const minutePlanDraftTextArg: Data = args?.minutePlanDraftText || null;
  const deckOutlineTextArg: Data = args?.deckOutlineText || null;
  const eventDate: Data = (args && args.eventDate) || null;
  const multipleSubmissions = !!(args && args.multipleSubmissions);
  const hasLiveDemo = !!(args && args.hasLiveDemo);
  const frozenArtifactsSupplied = !!args?.frozenArtifacts;
  const frozen: Set<Data> = new Set((args && args.frozenArtifacts) || []);
  const existingDraft: Data = (args && args.existingDraft) || {};
  const postDeliveryReport: Data = (args && args.postDeliveryReport) || null;
  const mode: Data = args?.mode || null;
  if (!mode) {
      log("No args.mode supplied — running today's default (submission-and-review) behaviour for backward compatibility.");
  }
  const isSubmissionMode = mode === 'submission';
  const isSliceModeRaw = mode === 'slice';
  let sliceRequestedDepth: Data = args?.depth || 'dirt';
  if (isSliceModeRaw && !args?.depth) {
      log("Slice mode: no args.depth supplied — defaulting to 'dirt'.");
  }
  if (isSliceModeRaw && !SLICE_DEPTH_ORDER.includes(sliceRequestedDepth)) {
      log(`Slice mode: unknown depth '${sliceRequestedDepth}' — defaulting to 'dirt'.`);
      sliceRequestedDepth = 'dirt';
  }
  const slicePriorIncrement: Data = args?.priorIncrement || null;
  const sliceDepthResult: Data = isSliceModeRaw ? computeEffectiveSliceDepthIndex(sliceRequestedDepth, slicePriorIncrement) : null;
  const sliceEffectiveDepthIndex: Data = sliceDepthResult ? sliceDepthResult.depthIndex : -1;
  const sliceEffectiveDepth: Data = sliceDepthResult ? SLICE_DEPTH_ORDER[sliceEffectiveDepthIndex] : null;
  const sliceRefusedBlocks: Data = sliceDepthResult ? sliceDepthResult.refused : [];
  if (sliceRefusedBlocks.length) {
      log(`Slice mode: whole-route-first refusal — requested '${sliceRequestedDepth}' but capped at '${sliceEffectiveDepth}' (${sliceRefusedBlocks.length} block(s) left at their prior depth): ${sliceRefusedBlocks[0].reason}`);
  }
  const isSliceHighway = isSliceModeRaw && sliceEffectiveDepth === 'highway';
  const evidenceMiningRaw = args?.evidenceMining;
  const isEvidenceMining = !!evidenceMiningRaw;
  const miningPurpose: Data = (evidenceMiningRaw && typeof evidenceMiningRaw === 'object' && evidenceMiningRaw.purpose) || 'verify';
  const miningLibraryRoot: Data = args?.libraryRoot || MINING_DEFAULT_LIBRARY_ROOT;
  const miningGaps: Data = Array.isArray(args?.evidenceGaps) ? args.evidenceGaps : [];
  const isSliceMode = isSliceModeRaw && !isSliceHighway && !isEvidenceMining;
  const isDeliveryMode: Data = mode === 'delivery' || isSliceHighway;
  if (isDeliveryMode && !frozenArtifactsSupplied) {
      frozen.add('claim');
      frozen.add('title');
      frozen.add('abstract');
  }
  const sliceHighwaySource: Data = isSliceHighway && slicePriorIncrement ? serializeSliceIncrementForHighway(slicePriorIncrement) : null;
  const exerciseInstructionsText: Data = sliceHighwaySource ? sliceHighwaySource.exercises : exerciseInstructionsTextArg;
  const minutePlanDraftText: Data = sliceHighwaySource ? sliceHighwaySource.minutePlan : minutePlanDraftTextArg;
  const deckOutlineText: Data = sliceHighwaySource ? sliceHighwaySource.deckOutline : deckOutlineTextArg;
  const sliceSlotMinutes: Data = (args && typeof args.slotMinutes === 'number') ? args.slotMinutes : 60;
  const sliceContentMinutes: Data = (args && typeof args.contentMinutes === 'number') ? args.contentMinutes : sliceSlotMinutes - 5;
  const arcGuardEnabled = args?.guard !== false;
  const assumptionsEnabled = args?.assumptions !== false;
  const assumptionEngagement: Data = ['booking', 'cfp', 'none'].includes(args?.engagement) ? args.engagement : 'none';
  const assumptionClientConsulted = args?.clientConsulted === true;
  const assumptionResultsById: Map<Data, Data> = new Map((Array.isArray(args?.assumptionResults) ? args.assumptionResults : [])
      .filter((r: Data) => r && typeof r.id === 'string' && (r.status === 'tested' || r.status === 'refuted') && typeof r.evidence === 'string' && r.evidence.trim())
      .map((r: Data) => [r.id, { status: r.status, evidence: r.evidence.trim() }]));
  const arcGuardInput: Data = {
      arcText: typeof args?.arcText === 'string' ? args.arcText.trim() : '',
      audienceRoles: Array.isArray(args?.audienceRoles) ? args.audienceRoles.filter((r: Data) => typeof r === 'string' && r.trim()).map((r: Data) => r.trim()) : [],
      coreSentences: normalizeCoreSentences(args?.coreSentence),
      conceptRanks: Array.isArray(args?.conceptRanks) ? args.conceptRanks.filter((r: Data) => r && typeof r.concept === 'string' && Number.isInteger(r.rank)) : [],
      lessons: Array.isArray(args?.lessons) ? args.lessons.filter((l: Data) => l && typeof l.id === 'string' && typeof l.rule === 'string' && (l.check === 'grep' || l.check === 'lens')) : [],
  };
  function computeSliceCutBlockIds(dryRunFindingsList: Data) {
      const fromFindings = dryRunFindingsList.filter((f: Data) => f.category === 'cut').map((f: Data) => f.blockId).filter(Boolean);
      const fromArgs: Data = Array.isArray(args?.cutBlocks) ? args.cutBlocks : [];
      return [...new Set([...fromFindings, ...fromArgs])];
  }
  const dryRunFindings: Data = Array.isArray(args?.dryRunFindings) ? args.dryRunFindings : [];
  for (const f of dryRunFindings) {
      if (f.category !== 'cut' && routeForDryRunFinding(f) === 'none') {
          log(`dryRunFindings: a rung ${f.rung} finding (category '${f.category}') does not route anywhere automatically — logged as a manual next step: ${f.note}`);
      }
  }
  const sliceCutBlockIds: Data = isSliceMode ? computeSliceCutBlockIds(dryRunFindings) : [];
  function dryRunFindingsAsActionable() {
      return dryRunFindings
          .map((f: Data) => ({
          finding: f.note,
          source: `P11 dry-run rung ${f.rung}`,
          severity: f.severity,
          action: f.note,
          routesToPhase: routeForDryRunFinding(f),
      }))
          .filter((f: Data) => f.routesToPhase !== 'none');
  }
  const artifactVersionStarts: Data = args?.artifactVersions || {};
  const audienceContextGiven = miningText(args?.audienceContext);
  const audienceContextText: Data = audienceContextGiven || '(not supplied)';
  const sourceStatusText = miningText(args?.sourceStatus);
  const miningApprovedRaw = args?.approvedSources;
  const miningCandidatesRaw: Data = Array.isArray(args?.candidateSources) ? args.candidateSources : [];
  function matchApprovedCandidate(entry: Data) {
      return miningCandidatesRaw.find((c: Data) => c.id === entry || c.url === entry);
  }
  function validateApprovedSources() {
      if (miningApprovedRaw === undefined || !miningGaps.length)
          return;
      if (!Array.isArray(miningApprovedRaw) || !miningApprovedRaw.length || miningApprovedRaw.some((e: Data) => typeof e !== 'string'))
          throw new Error('args.approvedSources must be a non-empty array of candidate ids or URLs');
      if (!miningCandidatesRaw.length)
          throw new Error('args.approvedSources needs args.candidateSources (the candidateSources of the proposal run) to validate against');
      const unknown = miningApprovedRaw.find((e: Data) => !matchApprovedCandidate(e));
      if (unknown !== undefined)
          throw new Error(`approved source '${unknown}' matches no proposed candidate`);
  }
  const miningProposeOnly = isEvidenceMining && miningGaps.length > 0 && miningApprovedRaw === undefined;
  const miningApprovedCandidates: Data = isEvidenceMining && miningGaps.length > 0 && Array.isArray(miningApprovedRaw)
      ? [...new Set(miningApprovedRaw.map((e: Data) => matchApprovedCandidate(e)))]
      : [];
  function validateMiningGapsAndLenses() {
      if (args?.evidenceGaps !== undefined && (!Array.isArray(args.evidenceGaps) || args.evidenceGaps.length > MINING_MAX_GAPS))
          throw new Error(`args.evidenceGaps must be an array of at most ${MINING_MAX_GAPS} named gaps`);
      const extraLenses: Data = Array.isArray(args?.lenses) ? args.lenses : [];
      const unknownLens = extraLenses.find((l: Data) => !MINING_EXTRA_LENSES.has(l));
      if (unknownLens !== undefined)
          throw new Error(`unknown evidence lens '${unknownLens}'`);
      validateApprovedSources();
  }
  function validateEvidenceMining() {
      if (!isSliceModeRaw)
          throw new Error("evidenceMining is only allowed in mode 'slice'");
      if (!MINING_PURPOSES.includes(miningPurpose))
          throw new Error(`evidenceMining.purpose must be one of ${MINING_PURPOSES.join(', ')}, got '${miningPurpose}'`);
      if (isSliceHighway)
          throw new Error("evidenceMining cannot share a run with a revision round: slice depth 'highway' runs the delivery pass, which includes one");
      if (miningPurpose === 'verify' && sliceEffectiveDepthIndex < SLICE_DEPTH_ORDER.indexOf('asphalt'))
          throw new Error(`evidenceMining purpose 'verify' needs depth 'asphalt', got '${sliceEffectiveDepth}'`);
      if (miningPurpose === 'discover' && !audienceContextGiven)
          throw new Error("evidenceMining purpose 'discover' requires args.audienceContext (who is in the room, what they already do and know)");
      if (miningPurpose === 'verify' && !sourceStatusText)
          throw new Error("evidenceMining purpose 'verify' requires args.sourceStatus (what is already verified, and where, per gap and open question)");
      validateMiningGapsAndLenses();
  }
  if (isEvidenceMining)
      validateEvidenceMining();
  const miningWantsSteelman = Array.isArray(args?.lenses) && args.lenses.includes('steelman');
  function miningClaimsText() {
      const inc = slicePriorIncrement;
      if (!inc)
          return '(no prior increment supplied: derive the core claims from the session concept and evidence above)';
      const claimLine: Data = inc.claim ? `Claim: ${inc.claim}\n` : '';
      const blockLines = (inc.blocks || []).map((b: Data) => `- ${b.name}: ${b.line || ''}`).join('\n');
      const slideLine: Data = (inc.slideTitles || []).length ? `\nSlides: ${inc.slideTitles.join(' | ')}` : '';
      return `${claimLine}${blockLines}${slideLine}`;
  }
  const language: Data = args?.language || 'en';
  if (!args?.language) {
      log(`No args.language supplied — defaulting output language to 'en'.`);
  }
  function normalizedPriorRun(raw: Data) {
      if (!raw || typeof raw !== 'object')
          return null;
      const { claim, premortem, loadBearing } = raw;
      if (claim !== undefined && claim !== null && typeof claim !== 'string') {
          log('priorRun.claim is malformed (not a string) — ignoring priorRun entirely.');
          return null;
      }
      if (premortem !== undefined && premortem !== null) {
          if (typeof premortem !== 'object' || (premortem.failureModes !== undefined && !Array.isArray(premortem.failureModes))) {
              log('priorRun.premortem is malformed (not an object, or failureModes is not an array) — ignoring priorRun entirely.');
              return null;
          }
      }
      if (loadBearing !== undefined && loadBearing !== null && typeof loadBearing !== 'object') {
          log('priorRun.loadBearing is malformed (not an object) — ignoring priorRun entirely.');
          return null;
      }
      return { claim: claim ?? null, premortem: premortem ?? null, loadBearing: loadBearing ?? null, versionRef: typeof raw.versionRef === 'string' ? raw.versionRef : null };
  }
  const priorRun = normalizedPriorRun(args?.priorRun || null);
  const sessionConceptText: Data = args?.sessionConceptText || null;
  const evidenceText: Data = env.evidence.text();
  if (!sessionConceptText && !evidenceText) {
      log('No sessionConceptText or evidenceText supplied — this run has no speaker concept or prior evidence to build on; every claim below is grounded only in speakerInventory/forensics/CfP mining.');
  }
  const sessionConceptBlock: Data = sessionConceptText
      ? `\n\nThe speaker's existing thinking on this session (their own concept, research, prior reviews, run sheet) — build on it, don't restart from zero:\n\n${sessionConceptText}`
      : '';
  const evidenceTextBlock: Data = evidenceText
      ? `\n\nRegistered evidence available to cite (evidence register rows, each with an EV-n id):\n\n${evidenceText}`
      : '';
  const EVIDENCE_RULES = 'Evidence discipline (hard rule): never invent a number, percentage, quote, study, name, or scene. Any factual claim not present in the inputs supplied above must be written as `[EVIDENCE NEEDED: <what is missing>]` instead of stated as fact. Opinions may stay as-is if they clearly read as the speaker\'s own view, not a factual claim.'
      + (evidenceText ? ' A factual claim may appear only if it cites an EV-n id present in the registered evidence supplied above (or in another supplied input); otherwise it must become `[EVIDENCE NEEDED: ...]`.' : '');
  const p0Summary: Data = speakerInventory
      ? { provided: true, raw: speakerInventory, placeholder: '[not supplied]' }
      : { provided: false, raw: null, placeholder: '[not supplied]' };
  const p0IsStructured = p0Summary.provided && typeof p0Summary.raw === 'object';
  function p0Text() {
      if (!p0Summary.provided)
          return p0Summary.placeholder;
      return p0IsStructured ? p0StructuredText(p0Summary.raw) : p0Summary.raw;
  }
  if (!speakerInventory) {
      log('WARNING: no speakerInventory in args — P0 is a human answer this method requires first. Proceeding with "unknown" placeholders; treat every P0-dependent gate below as unresolved until the real inventory is supplied.');
  }
  if (multipleSubmissions) {
      log('multipleSubmissions=true — P2b (multi-submission strategy: shared spine, persona allocation across submissions, withdrawal ranking) is OUT OF SCOPE for this workflow. Handle that allocation yourself before or alongside running this per-submission.');
  }
  const EFFECTIVE_AGENT_CALL_CAP: Data = isSliceMode ? (SLICE_CALL_CAPS[sliceEffectiveDepth] ?? AGENT_CALL_CAP) : AGENT_CALL_CAP;
  const BUILT_IN_CALL_CAP = EFFECTIVE_AGENT_CALL_CAP;
  const maxAgentsArg = args?.maxAgents;
  if (maxAgentsArg !== undefined && !(typeof maxAgentsArg === 'number' && Number.isInteger(maxAgentsArg) && maxAgentsArg > 0)) {
      throw new Error(`args.maxAgents must be a positive integer, got ${JSON.stringify(maxAgentsArg)}`);
  }
  if (maxAgentsArg !== undefined && maxAgentsArg > BUILT_IN_CALL_CAP) {
      log(`maxAgents ${maxAgentsArg} exceeds the built-in cap ${BUILT_IN_CALL_CAP} for this run; the built-in cap applies`);
  }
  const MAX_AGENTS_TIGHTENS = maxAgentsArg !== undefined && maxAgentsArg < BUILT_IN_CALL_CAP;
  const RUN_LIMIT: Data = MAX_AGENTS_TIGHTENS ? maxAgentsArg : BUILT_IN_CALL_CAP;
  return { BUILT_IN_CALL_CAP, EFFECTIVE_AGENT_CALL_CAP, EVIDENCE_RULES, MAX_AGENTS_TIGHTENS, RUN_LIMIT, arcGuardEnabled, arcGuardInput, args, artifactVersionStarts, assumptionClientConsulted, assumptionEngagement, assumptionResultsById, assumptionsEnabled, audienceContextText, cfpText, conferenceName, deckOutlineText, dryRunFindings, dryRunFindingsAsActionable, eventDate, evidenceTextBlock, exerciseInstructionsText, existingDraft, format, frozen, hasLiveDemo, isDeliveryMode, isEvidenceMining, isSliceHighway, isSliceMode, isSubmissionMode, language, maxAgentsArg, miningApprovedCandidates, miningClaimsText, miningGaps, miningLibraryRoot, miningProposeOnly, miningPurpose, miningWantsSteelman, minutePlanDraftText, mode, p0IsStructured, p0Text, postDeliveryReport, priorProgrammeText, priorRun, sessionConceptBlock, sliceContentMinutes, sliceCutBlockIds, sliceEffectiveDepth, sliceEffectiveDepthIndex, slicePriorIncrement, sliceRefusedBlocks, sliceRequestedDepth, sourceStatusText };
}

export type RunInput = ReturnType<typeof buildInput>;
