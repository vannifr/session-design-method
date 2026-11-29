import type { Ctx } from '../core/ctx';
import type { Data } from '../core/types';
import { CLAIM_GATE_SCHEMA, CLAIM_SCHEMA } from '../schemas/schemas';

export async function runP6(cx: Ctx, extraFeedback: Data) {
  const { log, safeAgent } = cx;
  const { EVIDENCE_RULES, conferenceName, evidenceTextBlock, existingDraft, format, frozen, language, p0Text, sessionConceptBlock } = cx.input;
  const st = cx.state;
    if (frozen.has('claim') && existingDraft.claim) {
        log('P6 skipped — claim is in frozenArtifacts; treating existingDraft.claim as fixed, not regenerating.');
        return existingDraft.claim;
    }
    if (existingDraft.claim && !extraFeedback) {
        log('P6 skipped — existingDraft.claim supplied, reusing (not frozen, so still subject to gate on a later run if feedback arrives).');
        return existingDraft.claim;
    }
    let attempts: Data = 0;
    let gate: Data = null;
    let draft: Data;
    while (attempts < 3) {
        attempts++;
        const revisionFeedbackLine: Data = extraFeedback ? `Revision feedback from validation: ${extraFeedback}` : '';
        const gateFailureLine: Data = gate ? `Previous attempt failed: ${gate.reason}. Fix that specific problem, don't just rephrase.` : '';
        draft = await safeAgent(`P6 — the single claim for a ${format} at "${conferenceName}". One sentence, defensible under hostile questioning.\n\nSpeaker inventory: ${p0Text()}\nWhy-now/differentiation (P3): ${JSON.stringify(st.whyNow)}\nPersonas/exit-state (P4): ${JSON.stringify(st.personaContext)}\n${revisionFeedbackLine}\n${gateFailureLine}\n\nExactly one clause, no "and". Genuinely arguable — if nobody could disagree, it's a topic, not a claim.${sessionConceptBlock}${evidenceTextBlock}\n\n${EVIDENCE_RULES}\n\nWrite the output in the language: ${language}.`, { schema: CLAIM_SCHEMA, phase: 'Design', label: `P6 claim attempt ${attempts}` });
        if (!draft) {
            log(`P6 attempt ${attempts} — agent call failed (likely rate limit). Stopping retries, needs a human pass.`);
            return null;
        }
        gate = await safeAgent(`Adversarially check this candidate single-claim. Claim: "${draft.claim}"\n\nGate: (1) exactly one clause, no "and"; (2) genuinely arguable. Default to failing if borderline.`, { schema: CLAIM_GATE_SCHEMA, phase: 'Design', label: `P6 claim gate check ${attempts}` });
        if (!gate) {
            log(`P6 gate check ${attempts} — agent call failed (likely rate limit). Treating claim as unverified, needs a human pass.`);
            return null;
        }
        if (gate.passesGate)
            return draft.claim;
    }
    log(`P6 — no candidate passed the gate after ${attempts} attempts. Last reason: ${gate ? gate.reason : 'unknown'}. This needs a human pass, not another automated attempt.`);
    return null;
}
