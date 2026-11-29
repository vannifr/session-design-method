import type { Ctx } from '../core/ctx';
import type { Data } from '../core/types';
import { PERSONAS_SCHEMA } from '../schemas/schemas';

function normalizedPersonas(cx: Ctx, raw: Data) {
  const { log } = cx;
    if (!Array.isArray(raw))
        return null;
    const ok = raw.every((p: Data) => p && typeof p.name === 'string' && typeof p.entryState === 'string' && typeof p.canNowSentence === 'string');
    if (!ok) {
        log('existingDraft.personas supplied but malformed (missing name/entryState/canNowSentence on at least one entry) — ignoring it and regenerating personas instead.');
        return null;
    }
    return raw;
}

export async function runP4(cx: Ctx, extraFeedback: Data) {
  const { log, safeAgent } = cx;
  const { EVIDENCE_RULES, conferenceName, existingDraft, format, language, p0Text, sessionConceptBlock } = cx.input;
  const st = cx.state;
    const reused = normalizedPersonas(cx, existingDraft.personas);
    if (reused && !extraFeedback) {
        log('P4 skipped — existingDraft.personas supplied and valid, reusing.');
        return { personas: reused, emotionalArc: null, discomfortPresent: null, closeDoesNotLandOnDiscomfort: null, nonGoals: [] };
    }
    const revisionFeedbackLine: Data = extraFeedback ? `Revision feedback from validation: ${extraFeedback}` : '';
    const result = await safeAgent(`P4 — participant-side outcomes, before any structure, for a ${format} at "${conferenceName}".\n\nSpeaker inventory: ${p0Text()}\nForensics (P1): ${JSON.stringify(st.forensics)}\nWhy-now/differentiation (P3): ${JSON.stringify(st.whyNow)}\n${revisionFeedbackLine}\n\nDefine 3-5 personas grounded in forensics evidence where available. For each: entry state, the private worry they will not voice, what a good session feels like TO THEM, what they'd tell a colleague on Monday, then exit state across six dimensions (cognitive, capability, artifact, social, identity — the most-skipped, often most important dimension — and experience), closing with "she/he can now ___". Name the emotional arc (default: recognition → surprise → discomfort → agency → commitment; discomfort must appear somewhere, the close must never land on it) and explicit non-goals.${sessionConceptBlock}\n\n${EVIDENCE_RULES}\n\nWrite canNowSentence and mondayStoryToColleague in the language: ${language}.`, { schema: PERSONAS_SCHEMA, phase: 'Design', label: 'P4 personas + exit state' });
    if (!result) {
        log('P4 — agent call failed (likely rate limit). Falling back to zero personas; every downstream phase that depends on P4 will be unreliable until this is re-run.');
        return { personas: [], emotionalArc: null, discomfortPresent: null, closeDoesNotLandOnDiscomfort: null, nonGoals: [], failed: true };
    }
    return result;
}
