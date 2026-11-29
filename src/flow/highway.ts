import type { Ctx } from '../core/ctx';
import { WorkflowAbortError } from '../core/errors';
import type { Data } from '../core/types';
import { runArcGuard, runAssumptionRegister } from '../modes/shared/guards';

export async function runHighway(cx: Ctx): Promise<void> {
  const { log } = cx;
  const { arcGuardEnabled, assumptionsEnabled, sliceRefusedBlocks } = cx.input;
  const st = cx.state;
  st.sliceIncrement = {
      depth: 'highway',
      blocks: st.loadBearing?.blocks || [],
      slideTitles: [],
      checkpoints: st.dryRunPlan ? st.dryRunPlan.rungs.map((r: Data) => r.whatToTest) : [],
      totalRange: null,
      refused: sliceRefusedBlocks,
      dod: {
          wholeRoute: !!st.loadBearing && !!st.artifacts.minutePlan,
          timingWithinSlot: st.structureTiming ? !!st.structureTiming.totalsUnderSlot : null,
          evidenceChecked: !!st.qualityChecklist,
          deliverable: !!st.artifacts.minutePlan && !!st.artifacts.exercises,
      },
      humanGate: { required: true, kind: 'live' },
  };
  if (arcGuardEnabled && !st.abortedReason && st.sliceIncrement.blocks.length) {
      try {
          st.sliceIncrement.guard = await runArcGuard(cx, st.sliceIncrement);
      }
      catch (err) {
          if (!(err instanceof WorkflowAbortError))
              throw err;
          st.abortedReason = err.reason;
          log(`Workflow aborted: ${st.abortedReason} while running the arc guard. Returning the increment without it.`);
      }
  }
  if (assumptionsEnabled && !st.abortedReason && st.sliceIncrement.blocks.length) {
      try {
          await runAssumptionRegister(cx, st.sliceIncrement);
      }
      catch (err) {
          if (!(err instanceof WorkflowAbortError))
              throw err;
          st.abortedReason = err.reason;
          log(`Workflow aborted: ${st.abortedReason} while running the assumption register. Returning the increment without it.`);
      }
  }
}
