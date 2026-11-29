import { applyArtifactGeneration } from '../core/artifacts';
import { MAX_REVISION_ROUNDS, PHASE_ORDER, REVISION_BUDGET_THRESHOLD } from '../core/constants';
import type { Ctx } from '../core/ctx';
import type { Data } from '../core/types';
import { runP10 } from '../phases/p10';
import { runP3 } from '../phases/p3';
import { runP4 } from '../phases/p4';
import { runP5 } from '../phases/p5';
import { runP6 } from '../phases/p6';
import { runP7, runP7Half } from '../phases/p7';
import { runP8, runP8Q } from '../phases/p8';
import { runP9 } from '../phases/p9';
import { DECK_SCHEMA, P8_SCHEMA } from '../schemas/schemas';

export async function runRevision(cx: Ctx): Promise<void> {
  const { budget, log, safeAgent } = cx;
  const { deckOutlineText, dryRunFindingsAsActionable, exerciseInstructionsText, frozen, isDeliveryMode, isSubmissionMode, minutePlanDraftText } = cx.input;
  const st = cx.state;
  function p7HalfActionableFindings(stressTest: Data) {
      if (!stressTest)
          return [];
      const out: Data = [];
      if (stressTest.measurementClaimMismatch?.found) {
          out.push({
              finding: stressTest.measurementClaimMismatch.note || 'P7½: what gets measured no longer sits at the level the claim asserts',
              source: 'P7½ instruction stress test',
              severity: 'high',
              action: 'realign the exercise measurement with the claim',
              routesToPhase: stressTest.measurementClaimMismatch.unmeasurableInThisFormat ? 'P6' : 'P7',
          });
      }
      if (stressTest.timingImpactMinutes) {
          out.push({
              finding: `P7½ instruction fixes carry a timing impact of ~${stressTest.timingImpactMinutes} minute(s)`,
              source: 'P7½ instruction stress test',
              severity: 'medium',
              action: 'carry the timing impact into the minute plan',
              routesToPhase: 'P8',
          });
      }
      return out;
  }
  function collectActionableFindings(reviews: Data) {
      const personaFindings = reviews.flatMap((r: Data) => r.findings).filter((f: Data) => f.severity !== 'low' && f.routesToPhase !== 'none' && f.routesToPhase !== 'P11');
      if (!isDeliveryMode)
          return personaFindings;
      return [...personaFindings, ...p7HalfActionableFindings(st.instructionStressTest), ...dryRunFindingsAsActionable()];
  }
  const frozenPhases: Set<Data> = new Set();
  if (frozen.has('claim'))
      frozenPhases.add('P6');
  if (frozen.has('title') || frozen.has('abstract'))
      frozenPhases.add('P9');
  if (frozen.has('minutePlan'))
      frozenPhases.add('P8');
  async function rerunP7Onward(feedbackText: Data) {
      st.loadBearing = isSubmissionMode ? null : await runP7(cx, feedbackText);
      if (isDeliveryMode && st.loadBearing?.exerciseArtifact) {
          applyArtifactGeneration(cx, 'exercises', 'exerciseMaterial', st.loadBearing.exerciseArtifact, !!(st.artifactState.exercises || exerciseInstructionsText));
      }
      st.instructionStressTest = isSubmissionMode ? null : await runP7Half(cx);
      st.structureTiming = isSubmissionMode ? null : await runP8(cx, feedbackText);
      st.deckCraft = isSubmissionMode ? null : await runP8Q(cx, feedbackText);
  }
  async function rerunP6Onward(feedbackText: Data) {
      st.claim = await runP6(cx, feedbackText);
      await rerunP7Onward(feedbackText);
  }
  async function rerunP5Onward(feedbackText: Data) {
      st.premortem = await runP5(cx);
      await rerunP6Onward(feedbackText);
  }
  async function rerunP4Onward(feedbackText: Data) {
      st.personaContext = await runP4(cx, feedbackText);
      await rerunP5Onward(feedbackText);
  }
  async function rerunP3Onward(feedbackText: Data) {
      st.whyNow = await runP3(cx, feedbackText);
      await rerunP4Onward(feedbackText);
  }
  st.actionable = collectActionableFindings(st.personaReviews);
  while (st.actionable.length && st.revisionRound < MAX_REVISION_ROUNDS) {
      if (frozenPhases.size && st.actionable.every((f: Data) => frozenPhases.has(f.routesToPhase))) {
          log(`Revision round skipped — all ${st.actionable.length} actionable finding(s) route only to frozen artifact(s) (${[...frozenPhases].join(', ')}); frozenArtifacts forbids regenerating them. Listed as unresolved, needs a human pass.`);
          break;
      }
      if (budget && budget.total && budget.spent() / budget.total > REVISION_BUDGET_THRESHOLD) {
          log(`Revision round skipped — budget already at ${REVISION_BUDGET_THRESHOLD * 100}%+ of total; proceeding to synthesis with unresolved findings.`);
          break;
      }
      st.revisionRound++;
      const targets: Data = [...new Set(st.actionable.map((f: Data) => f.routesToPhase))];
      const validIndices = targets.map((t: Data) => PHASE_ORDER.indexOf(t)).filter((i: Data) => i >= 0);
      const earliestIdx = validIndices.reduce((min: Data, i: Data) => (i < min ? i : min), validIndices[0]);
      const stageFrom = PHASE_ORDER[earliestIdx];
      const feedbackText = st.actionable.map((f: Data) => `[routes to ${f.routesToPhase}, ${f.severity}] ${f.finding} — action: ${f.action || '(none stated)'}`).join('\n');
      log(`Revision round ${st.revisionRound}: ${st.actionable.length} finding(s) route to {${targets.join(', ')}} — earliest implicated phase is ${stageFrom}. Re-running from there through P10, once.`);
      if (stageFrom === 'P1' || stageFrom === 'P3') {
          await rerunP3Onward(feedbackText);
      }
      else if (stageFrom === 'P4') {
          await rerunP4Onward(feedbackText);
      }
      else if (stageFrom === 'P5') {
          await rerunP5Onward(feedbackText);
      }
      else if (stageFrom === 'P6') {
          await rerunP6Onward(feedbackText);
      }
      else if (stageFrom === 'P7') {
          await rerunP7Onward(feedbackText);
      }
      else if (stageFrom === 'P8') {
          if (isDeliveryMode) {
              st.structureTiming = await runP8(cx, feedbackText);
          }
          else if (minutePlanDraftText) {
              st.structureTiming = await safeAgent(`Re-review the P8 minute plan given this validation feedback: ${feedbackText}\n\nOriginal plan:\n\n${minutePlanDraftText}`, { schema: P8_SCHEMA, phase: 'Revision', label: `P8 re-review round ${st.revisionRound}` });
          }
          else {
              log('P8 finding raised but no minutePlanDraftText available to re-review — carried into synthesis as a manual next step instead.');
          }
      }
      else if (stageFrom === 'P8¾') {
          if (isDeliveryMode) {
              st.deckCraft = await runP8Q(cx, feedbackText);
          }
          else if (deckOutlineText) {
              st.deckCraft = await safeAgent(`Re-review the P8¾ deck craft check given this validation feedback: ${feedbackText}\n\nOriginal deck outline:\n\n${deckOutlineText}\n\nSingle claim (P6): ${st.claim || '[none passed gate]'}`, { schema: DECK_SCHEMA, phase: 'Revision', label: `P8¾ re-review round ${st.revisionRound}` });
          }
          else {
              log('P8¾ finding raised but no deckOutlineText available to re-review — carried into synthesis as a manual next step instead.');
          }
      }
      st.titleAbstract = await runP9(cx);
      st.personaReviews = await runP10(cx, st.personaContext.personas);
      st.actionable = collectActionableFindings(st.personaReviews);
  }
  if (st.actionable.length) {
      log(`${st.actionable.length} finding(s) still route back after ${MAX_REVISION_ROUNDS} revision round(s) — not looping further automatically (cost bound). Listed in the synthesis as unresolved, needs a human pass.`);
  }
}
