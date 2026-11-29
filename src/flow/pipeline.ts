import { applyArtifactGeneration } from '../core/artifacts';
import type { Ctx } from '../core/ctx';
import type { Data } from '../core/types';
import { runP1 } from '../phases/p1';
import { runP10 } from '../phases/p10';
import { runP11Plan, runQualityChecklist } from '../phases/p11';
import { runP2, runP2FactGate } from '../phases/p2';
import { runP3 } from '../phases/p3';
import { runP4 } from '../phases/p4';
import { runP5 } from '../phases/p5';
import { runP6 } from '../phases/p6';
import { runP7, runP7Half } from '../phases/p7';
import { runP8, runP8Q } from '../phases/p8';
import { runP9 } from '../phases/p9';
import { runRevision } from './revision';

export async function runPipeline(cx: Ctx): Promise<void> {
  const { log, phase, runParallelSafe, safeAgent } = cx;
  const { EVIDENCE_RULES, conferenceName, deckOutlineText, exerciseInstructionsText, format, isDeliveryMode, isSubmissionMode, language, minutePlanDraftText, mode } = cx.input;
  const st = cx.state;
  phase('Positioning');
  if (isDeliveryMode) {
      log('Delivery mode — P1/P2/P3 skipped on the initial pass (positioning was settled at submission); a revision finding can still route back to P3.');
  }
  else {
      const [forensicsResult, cfpMiningRaw] = await runParallelSafe([() => runP1(cx), () => runP2(cx)]);
      st.forensics = forensicsResult;
      st.cfpMining = cfpMiningRaw;
      await runP2FactGate(cx, cfpMiningRaw);
  }
  st.whyNow = isDeliveryMode ? null : await runP3(cx, null);
  phase('Design');
  st.personaContext = await runP4(cx, null);
  st.premortem = await runP5(cx);
  st.claim = await runP6(cx, null);
  st.loadBearing = isSubmissionMode ? null : await runP7(cx, null);
  if (isDeliveryMode && st.loadBearing?.exerciseArtifact) {
      applyArtifactGeneration(cx, 'exercises', 'exerciseMaterial', st.loadBearing.exerciseArtifact, !!(st.artifactState.exercises || exerciseInstructionsText));
  }
  if (isSubmissionMode && (exerciseInstructionsText || minutePlanDraftText || deckOutlineText)) {
      log('Submission mode — P7½/P8/P8¾ do NOT run even though build material was supplied; per Part 4, submission does not need a built session. Ignored.');
  }
  st.instructionStressTest = isSubmissionMode ? null : await runP7Half(cx);
  st.structureTiming = isSubmissionMode ? null : await runP8(cx, null);
  st.deckCraft = isSubmissionMode ? null : await runP8Q(cx, null);
  phase('Validation');
  st.titleAbstract = await runP9(cx);
  st.personaReviews = await runP10(cx, st.personaContext.personas);
  await runRevision(cx);
  st.qualityChecklist = await runQualityChecklist(cx);
  let checklistSectionSummary: Data = null;
  if (st.qualityChecklist) {
      checklistSectionSummary = {};
      for (const it of st.qualityChecklist.items) {
          checklistSectionSummary[it.section] = checklistSectionSummary[it.section] || { satisfied: 0, waived: 0, open: 0 };
          checklistSectionSummary[it.section][it.status]++;
      }
  }
  st.dryRunPlan = await runP11Plan(cx);
  phase('Synthesis');
  st.artifacts = { exercises: st.artifactState.exercises, minutePlan: st.artifactState.minutePlan, deckOutline: st.artifactState.deckOutline };
  st.synthesis = await safeAgent(`Synthesize a full Session Design Method v2 run into one report for a ${format} at "${conferenceName}" (${st.revisionRound} revision round(s) ran, mode: ${mode || 'default'}).\n\nP1 forensics: ${JSON.stringify(st.forensics)}\nP2 CfP mining (fact-gated): ${JSON.stringify(st.cfpMining)}\nP3 why-now/differentiation: ${JSON.stringify(st.whyNow)}\nP4 personas/exit-state: ${JSON.stringify(st.personaContext)}\nP5 pre-mortem: ${JSON.stringify(st.premortem)}\nP6 single claim: ${st.claim || 'FAILED — no candidate passed the gate'}\nP7 load-bearing/coherence: ${JSON.stringify(st.loadBearing)}\nP7½ instruction stress test: ${JSON.stringify(st.instructionStressTest)}\nP8 structure/timing: ${JSON.stringify(st.structureTiming)}\nP8¾ deck craft: ${JSON.stringify(st.deckCraft)}\nP9 title/abstract: ${JSON.stringify(st.titleAbstract)}\nP10 persona reviews (post-revision): ${JSON.stringify(st.personaReviews)}\nP11 dry-run plan: ${JSON.stringify(st.dryRunPlan)}\nQuality checklist section summary (pass/waived/open counts, not the full item list): ${JSON.stringify(checklistSectionSummary)}\nArtifact versions: ${JSON.stringify({ exercises: st.artifacts.exercises?.version ?? null, minutePlan: st.artifacts.minutePlan?.version ?? null, deckOutline: st.artifacts.deckOutline?.version ?? null })}\nUnresolved findings after max revision rounds: ${JSON.stringify(st.actionable)}\n\nWrite a compact status report: which gates passed/failed/were skipped, the claim and whether it's usable, the load-bearing recommendation, the accept/reject spread with the strongest remaining findings, and an explicit manual-next-steps list for what this workflow cannot do: (a) re-confirm P0 speaker inventory is complete and current, (b) P2b multi-submission allocation if multipleSubmissions was flagged, (c) P7½/P8/P8¾ if they were skipped for lack of input, (d) execute the P11 dry-run plan above — these are physical/human steps, not automatable, but the structured plan names what to test at each rung and when, (e) any finding still routing back after the revision-round cap.\n\n${EVIDENCE_RULES}\n\nWrite the output in the language: ${language}.`, { phase: 'Synthesis', label: 'Final report' });
}
