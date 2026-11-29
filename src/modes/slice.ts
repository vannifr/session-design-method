import { SLICE_HUMAN_GATE_KIND, SLICE_REVIEW_PERSONAS } from '../core/constants';
import type { Ctx } from '../core/ctx';
import type { Data } from '../core/types';
import { arcGuardInputBlock } from '../gates/arc-guard';
import { SLICE_DECK_CRAFT_CHECK_SCHEMA, SLICE_EXERCISE_STRESS_TEST_SCHEMA, SLICE_PERSONA_CHECK_SCHEMA, SLICE_PERSONA_REVIEW_SCHEMA, SLICE_PREMORTEM_TOP3_SCHEMA, buildSliceIncrementSchema } from '../schemas/schemas';
import { runArcGuard, runAssumptionRegister } from './shared/guards';

export async function runSlice(cx: Ctx): Promise<void> {
  const { log, phase, safeAgent } = cx;
  const { EVIDENCE_RULES, arcGuardEnabled, arcGuardInput, assumptionsEnabled, conferenceName, existingDraft, format, language, p0Text, sliceContentMinutes, sliceCutBlockIds, sliceEffectiveDepth, sliceEffectiveDepthIndex, slicePriorIncrement, sliceRefusedBlocks, sliceRequestedDepth } = cx.input;
  const st = cx.state;
  phase('Design');
  log(`Slice mode — depth: ${sliceEffectiveDepth} (requested: ${sliceRequestedDepth}).`);
  const sliceDepthIndex = sliceEffectiveDepthIndex;
  const priorBlocks: Data = slicePriorIncrement ? (slicePriorIncrement.blocks || []) : [];
  const remainingPriorBlocks = priorBlocks.filter((b: Data) => !sliceCutBlockIds.includes(b.id));
  if (sliceCutBlockIds.length) {
      const actuallyCut = priorBlocks.filter((b: Data) => sliceCutBlockIds.includes(b.id));
      log(`Slice mode: ${actuallyCut.length} block(s) marked for removal before deepening (${sliceCutBlockIds.join(', ')}) — removed from the route, never carried forward or deepened.`);
  }
  const NO_FILE_WRITE_INSTRUCTION = 'Return your output as structured data only — you must NOT create or edit any file (oefeningen.md, minutenplan.md, deck-outline.md, skelet-<depth>.md or anything else); the caller writes every artefact from what you return.';
  const depthInstructions = [
      `Depth: DIRT ROAD — "the manual work around". Per block, produce ONLY: id, name, the one sentence the speaker actually says (line), the interaction in <= 8 words, and a durationRange [min, max] in minutes. No evidence lines, no personas, no pre-mortem, no slide text, no speaker notes — those belong to deeper passes, not this one. Also produce slideTitles (<= 20, title-only) and <= 4 checkpoints (cumulative, e.g. "10 min in: intro done").`,
      `Depth: COBBLESTONE ROAD — "the bare minimal implementation". Per block, in addition to the dirt-depth fields (id, name, line, interaction, durationRange), add: keyLines (<= 3), sourceLine (an EV-n id from registered evidence, or [OPINION]/[EVIDENCE NEEDED: ...] — never invent a number or quote), slideText (one line), isDemoBlock (true only for a live-demo block) and, when isDemoBlock is true, demoCheck: { command, expectedResult, fallback }. Keep slideTitles and checkpoints from the dirt pass, refined if needed.`,
      `Depth: ASPHALT ROAD — "the sober implementation". Per block, in addition to the cobblestone-depth fields, add: slideTexts (full slide text for every slide this block owns), verbatimOpening and verbatimClosing (null except on the opening/closing blocks), demoFallback (null unless isDemoBlock), isExerciseBlock (true only for the load-bearing diagnostic-exercise block) and, ONLY on that one block, exerciseMaterial (the full exercise text and participant-facing instructions — null on every other block).`,
  ][sliceDepthIndex];
  const priorBlocksBlock: Data = remainingPriorBlocks.length
      ? `\n\nPrior increment's blocks to deepen (already valid at '${slicePriorIncrement.depth}' depth — carry every field forward and ADD this depth's new fields, don't restart from zero):\n\n${JSON.stringify(remainingPriorBlocks)}`
      : '\n\nNo prior increment — this is the first pass; design the whole route from scratch at this depth.';
  const SLICE_INCREMENT_SCHEMA = buildSliceIncrementSchema(sliceDepthIndex);
  const generated = await safeAgent(`Dimensional planning — slice mode, for a ${format} at "${conferenceName}". Design the WHOLE session as a working, deliverable whole at exactly ONE depth — never one block ahead of the others.\n\n${depthInstructions}${priorBlocksBlock}\n\nSpeaker inventory (P0): ${p0Text()}\nSingle claim (P6, if known): ${st.claim || existingDraft.claim || '[not yet established]'}${arcGuardEnabled ? arcGuardInputBlock(arcGuardInput) : ''}\n\n${NO_FILE_WRITE_INSTRUCTION}\n\n${EVIDENCE_RULES}\n\nWrite the output in the language: ${language}.`, { schema: SLICE_INCREMENT_SCHEMA, phase: 'Design', label: `Slice ${sliceEffectiveDepth} generation`, agentType: 'session-designer-readonly' });
  const sliceBlocks: Data = generated ? generated.blocks : [];
  const sliceSlideTitles: Data = generated ? generated.slideTitles : [];
  const sliceCheckpoints: Data = generated ? generated.checkpoints : [];
  let slicePremortemTop3: Data = null;
  let slicePersonaCheck: Data = null;
  let sliceExerciseStressTest: Data = null;
  let sliceDeckCraftCheck: Data = null;
  const slicePersonaReviews: Data = [];
  if (generated && sliceDepthIndex >= 1) {
      const premortemResult = await safeAgent(`Top-3 pre-mortem (capped), for the '${sliceEffectiveDepth}'-depth route above: ${JSON.stringify(sliceBlocks)}\n\nName only the 3 most likely reasons this session gets a mediocre rating right now — not an exhaustive list.\n\n${NO_FILE_WRITE_INSTRUCTION}`, { schema: SLICE_PREMORTEM_TOP3_SCHEMA, phase: 'Design', label: 'Slice premortem top-3', agentType: 'session-designer-readonly' });
      slicePremortemTop3 = premortemResult ? premortemResult.top3 : null;
      slicePersonaCheck = await safeAgent(`ONE combined persona check for the route above (blocks: ${JSON.stringify(sliceBlocks)}). Review it as a SINGLE combined persona that MUST be non-technical (isNonTechnical: true) — the point is to catch what a technical read-through misses. Name the persona and list findings.\n\n${NO_FILE_WRITE_INSTRUCTION}`, { schema: SLICE_PERSONA_CHECK_SCHEMA, phase: 'Design', label: 'Slice persona check', agentType: 'session-designer-readonly' });
  }
  if (generated && sliceDepthIndex >= 2) {
      const exerciseBlock = sliceBlocks.find((b: Data) => b.isExerciseBlock);
      if (exerciseBlock?.exerciseMaterial) {
          sliceExerciseStressTest = await safeAgent(`Read this exercise's instructions as literally and uncharitably as a real participant would (same discipline as P7½): ${exerciseBlock.exerciseMaterial}\n\n${NO_FILE_WRITE_INSTRUCTION}`, { schema: SLICE_EXERCISE_STRESS_TEST_SCHEMA, phase: 'Design', label: 'Slice exercise stress test', agentType: 'session-designer-readonly' });
      }
      sliceDeckCraftCheck = await safeAgent(`Deck/visual craft check (same discipline as P8¾) for the slide texts in this route: ${JSON.stringify(sliceBlocks.map((b: Data) => b.slideTexts))}\n\n${NO_FILE_WRITE_INSTRUCTION}`, { schema: SLICE_DECK_CRAFT_CHECK_SCHEMA, phase: 'Design', label: 'Slice deck craft check', agentType: 'session-designer-readonly' });
      for (const personaName of SLICE_REVIEW_PERSONAS) {
          const review = await safeAgent(`Simulate a persona review (same discipline as P10, at most 4 reviews total) for the route above. Reviewing AS: ${personaName}.\n\nRoute: ${JSON.stringify(sliceBlocks)}\n\n${NO_FILE_WRITE_INSTRUCTION}`, { schema: SLICE_PERSONA_REVIEW_SCHEMA, phase: 'Design', label: `Slice persona review: ${personaName}`, agentType: 'session-designer-readonly' });
          if (review)
              slicePersonaReviews.push({ name: personaName, ...review });
      }
  }
  function computeSliceTimingGate(blocks: Data, contentMinutes: Data) {
      const totalMin = blocks.reduce((sum: Data, b: Data) => sum + (Array.isArray(b.durationRange) ? b.durationRange[0] : 0), 0);
      const totalMax = blocks.reduce((sum: Data, b: Data) => sum + (Array.isArray(b.durationRange) ? b.durationRange[1] : 0), 0);
      if (totalMax <= contentMinutes) {
          return { timingWithinSlot: true, totalRange: [totalMin, totalMax], cutProposals: [] };
      }
      let over: Data = totalMax - contentMinutes;
      const cutProposals: Data = [];
      for (let i: Data = blocks.length - 1; i >= 0 && over > 0; i--) {
          const b = blocks[i];
          const upper: Data = Array.isArray(b.durationRange) ? b.durationRange[1] : 0;
          cutProposals.push(`remove block "${b.name}" entirely (~${upper} min) — cut whole blocks before trimming any interaction`);
          over -= upper;
      }
      if (over > 0) {
          cutProposals.push(`still ~${over} min over the slot after removing whole blocks — trim interactions/instructions next, not before`);
      }
      return { timingWithinSlot: false, totalRange: [totalMin, totalMax], cutProposals };
  }
  const timingGate = computeSliceTimingGate(sliceBlocks, sliceContentMinutes);
  if (!timingGate.timingWithinSlot) {
      log(`Slice mode: timingWithinSlot false — total upper bound ${timingGate.totalRange[1]} min exceeds contentMinutes (${sliceContentMinutes}). Cut proposals: ${timingGate.cutProposals.join('; ')}`);
  }
  const evidenceChecked: Data = sliceDepthIndex === 0 ? true : sliceBlocks.every((b: Data) => typeof b.sourceLine === 'string' && b.sourceLine.length > 0);
  st.sliceIncrement = {
      depth: sliceEffectiveDepth,
      blocks: sliceBlocks,
      slideTitles: sliceSlideTitles,
      checkpoints: sliceCheckpoints,
      totalRange: timingGate.totalRange,
      refused: sliceRefusedBlocks,
      dod: {
          wholeRoute: !!generated,
          timingWithinSlot: timingGate.timingWithinSlot,
          evidenceChecked,
          deliverable: !!generated,
      },
      humanGate: { required: true, kind: SLICE_HUMAN_GATE_KIND[sliceEffectiveDepth] },
      cutProposals: timingGate.cutProposals,
      ...(slicePremortemTop3 ? { premortemTop3: slicePremortemTop3 } : {}),
      ...(slicePersonaCheck ? { personaCheck: slicePersonaCheck } : {}),
      ...(sliceExerciseStressTest ? { exerciseStressTest: sliceExerciseStressTest } : {}),
      ...(sliceDeckCraftCheck ? { deckCraftCheck: sliceDeckCraftCheck } : {}),
      ...(slicePersonaReviews.length ? { personaReviews: slicePersonaReviews } : {}),
  };
  if (arcGuardEnabled && generated)
      st.sliceIncrement.guard = await runArcGuard(cx, st.sliceIncrement);
  if (assumptionsEnabled && generated)
      await runAssumptionRegister(cx, st.sliceIncrement);
  log(`Slice mode: increment complete at depth '${sliceEffectiveDepth}'. Human gate required before continuing: ${SLICE_HUMAN_GATE_KIND[sliceEffectiveDepth]}. This run never auto-continues to the next depth — start a NEW run with args.priorIncrement = this result.increment and args.dryRunFindings from the gate.`);
  phase('Synthesis');
  st.synthesis = await safeAgent(`Synthesize a slice-mode (dimensional planning) increment for a ${format} at "${conferenceName}", depth '${sliceEffectiveDepth}'.\n\nIncrement: ${JSON.stringify(st.sliceIncrement)}\n\nWrite a compact status report: is this a working whole at this depth, does timing fit the slot, what the human gate is (${SLICE_HUMAN_GATE_KIND[sliceEffectiveDepth]}), how many open assumptions remain (${st.sliceIncrement.assumptions ? st.sliceIncrement.assumptions.filter((a: Data) => a.status === 'open').length : 'register off'}) and the client reminder if the increment carries one, and what to do after it — start a new run with args.priorIncrement set to this increment, one depth higher.`, { phase: 'Synthesis', label: 'Final report', agentType: 'session-designer-readonly' });
}
