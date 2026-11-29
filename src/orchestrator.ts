import { createCtx } from './core/ctx';
import { WorkflowAbortError } from './core/errors';
import type { Data } from './core/types';
import { runHighway } from './flow/highway';
import { runPipeline } from './flow/pipeline';
import { computeAutonomousGate } from './gates/autonomous';
import { runEvidenceMining, runMiningProposeOnly } from './modes/mining';
import { runRetro } from './modes/retro';
import { runSlice } from './modes/slice';
import type { Env } from './ports/ports';

export async function run(env: Env): Promise<Data> {
  const cx = createCtx(env);
  const { log } = cx;
  const { BUILT_IN_CALL_CAP, RUN_LIMIT, arcGuardEnabled, args, isEvidenceMining, isSliceHighway, isSliceMode, maxAgentsArg, miningProposeOnly, postDeliveryReport } = cx.input;
  const st = cx.state;
  try {
      if (postDeliveryReport) await runRetro(cx);
      else if (miningProposeOnly) await runMiningProposeOnly(cx);
      else if (isEvidenceMining) await runEvidenceMining(cx);
      else if (isSliceMode) await runSlice(cx);
      else await runPipeline(cx);
  }
  catch (err) {
      if (err instanceof WorkflowAbortError) {
          st.abortedReason = err.reason;
          log(`Workflow aborted: ${st.abortedReason} (after ${st.agentCallCount} agent() attempt(s)). Returning partial results computed so far.`);
      }
      else {
          throw err;
      }
  }
  if (isSliceHighway) await runHighway(cx);
  const autonomousRequested = args?.autonomous === true;
  const autonomousActive = autonomousRequested && (isSliceMode || isSliceHighway);
  if (autonomousRequested && !autonomousActive)
      log('args.autonomous is ignored outside slice mode (and in evidence mining); no gate is computed.');
  if (st.sliceIncrement && st.abortedReason === 'MAX_AGENTS_EXCEEDED') {
      const done: Data = [
          ...(isSliceHighway ? [['loadBearing', st.loadBearing], ['exercises', st.artifacts.exercises], ['minutePlan', st.artifacts.minutePlan], ['deckOutline', st.artifacts.deckOutline], ['dryRunPlan', st.dryRunPlan], ['qualityChecklist', st.qualityChecklist]] : [['generation', true]]),
          ['guard', st.sliceIncrement.guard], ['assumptions', st.sliceIncrement.assumptions], ['synthesis', st.synthesis],
      ];
      st.sliceIncrement.complete = false;
      st.sliceIncrement.completed = done.filter(([, v]: Data) => !!v).map(([k]: Data) => k);
  }
  if (autonomousActive && st.sliceIncrement) {
      const gate = computeAutonomousGate(st.sliceIncrement, {
          abortedReason: st.abortedReason,
          guardEnabled: arcGuardEnabled,
          engagement: args?.engagement,
          pendingYou: args?.pendingYou,
          priorIncrement: args?.priorIncrement,
          artifacts: st.artifacts,
      });
      st.sliceIncrement.humanGate = {
          ...st.sliceIncrement.humanGate,
          required: gate.required,
          reasons: gate.reasons,
          ...(gate.carriedMarkers.length ? { carriedMarkers: gate.carriedMarkers } : {}),
      };
  }
  return {
      forensics: st.forensics, cfpMining: st.cfpMining, whyNow: st.whyNow,
      personas: st.personaContext, premortem: st.premortem,
      claim: st.claim, loadBearing: st.loadBearing, instructionStressTest: st.instructionStressTest, structureTiming: st.structureTiming, deckCraft: st.deckCraft,
      titleAbstract: st.titleAbstract, personaReviews: st.personaReviews,
      revisionRounds: st.revisionRound, unresolvedFindings: st.actionable,
      dryRunPlan: st.dryRunPlan,
      artifacts: st.artifacts, qualityChecklist: st.qualityChecklist,
      synthesis: st.synthesis,
      increment: st.sliceIncrement,
      ...(st.evidenceReport ? { evidenceReport: st.evidenceReport } : {}),
      retroInput: { claim: st.claim, premortem: st.premortem, loadBearing: st.loadBearing },
      ...(st.postDeliveryRetro !== undefined ? { postDeliveryRetro: st.postDeliveryRetro } : {}),
      ...(st.abortedReason ? { abortedReason: st.abortedReason } : {}),
      ...((maxAgentsArg !== undefined || autonomousActive) ? { agentUsage: { used: [st.agentCallCount, RUN_LIMIT].sort((x: Data, y: Data) => x - y)[0], builtInCap: BUILT_IN_CALL_CAP, maxAgents: maxAgentsArg ?? null } } : {}),
  };
}
