import type { Ctx } from '../core/ctx';
import type { Data } from '../core/types';
import { P3_GATE_SCHEMA, WHY_NOW_SCHEMA } from '../schemas/schemas';

export async function runP3(cx: Ctx, extraFeedback: Data) {
  const { log, safeAgent } = cx;
  const { conferenceName, format, p0Text, sessionConceptBlock } = cx.input;
  const st = cx.state;
    let attempts: Data = 0;
    let gate: Data = null;
    let candidate: Data = null;
    while (attempts < 2) {
        attempts++;
        const revisionFeedbackLine: Data = extraFeedback ? `Revision feedback from validation: ${extraFeedback}` : '';
        const gateFailureLine: Data = gate ? `Previous attempt failed the gate: ${gate.reason}. Fix that specific problem.` : '';
        candidate = await safeAgent(`P3 — why-now and differentiation, for a ${format} at "${conferenceName}".\n\nSpeaker inventory (P0): ${p0Text()}\nForensics (P1): ${JSON.stringify(st.forensics)}\nCfP mining (P2, fact-gated): ${JSON.stringify(st.cfpMining)}\n${revisionFeedbackLine}\n${gateFailureLine}\n\nApply the test: "this could not have been given two years ago, AND will be common knowledge in three." Both halves must genuinely pass. Then name the three most likely competing submissions (use P1's named competitors if given) and state explicitly what makes this session not one of them — "my delivery/style" alone is NOT a valid differentiator; set differentiationIsJustDeliveryStyle to true if that's all you have.\n\nThen assess whether the chosen format ("${format}") is actually the right format for this claim and differentiation. If P1 forensics data is available (formatTracksAndSlotLengths, slotsPerFormat), factor in competition density per format — e.g. if the talk track is saturated and the design's payload is experiential, a workshop slot may be a better fit. If P1 is not available, assess fit based on the claim/payload alone. Set formatChoiceJustified to true if the format is the right choice, false if another format would serve the claim better. State formatChoiceReasoning. If formatChoiceJustified is false, name alternativeFormatWorthConsidering (e.g. "workshop" or "talk"). This is informational — it does not affect the why-now gate.${sessionConceptBlock}`, { schema: WHY_NOW_SCHEMA, phase: 'Positioning', label: `P3 why-now attempt ${attempts}` });
        if (!candidate) {
            log(`P3 attempt ${attempts} — agent call failed (likely rate limit). Stopping retries, flagging unresolved.`);
            return { gateUnresolved: true, gateFailed: true };
        }
        gate = await safeAgent(`Adversarially check this P3 result against its gate: ${JSON.stringify(candidate)}\n\nGate: both halves of the why-now test must genuinely hold, AND differentiationIsJustDeliveryStyle must be false (a real differentiator beyond delivery style must be named). Be strict.`, { schema: P3_GATE_SCHEMA, phase: 'Positioning', label: `P3 gate check ${attempts}` });
        if (!gate) {
            log(`P3 gate check ${attempts} — agent call failed (likely rate limit). Treating candidate as unverified, flagging unresolved.`);
            return { ...candidate, gateUnresolved: true, gateFailed: true };
        }
        if (gate.passesGate)
            return candidate;
    }
    log(`P3 — no candidate passed the gate after ${attempts} attempts. Last reason: ${gate ? gate.reason : 'unknown'}. Returning the last draft, flagged unresolved.`);
    return { ...candidate, gateUnresolved: true };
}
