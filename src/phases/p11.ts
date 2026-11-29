import { QUALITY_CHECKLIST_TEXT } from '../core/constants';
import type { Ctx } from '../core/ctx';
import type { Data } from '../core/types';
import { CHECKLIST_SCHEMA, DRY_RUN_PLAN_SCHEMA } from '../schemas/schemas';

export async function runQualityChecklist(cx: Ctx) {
  const { log, safeAgent } = cx;
  const { EVIDENCE_RULES, dryRunFindings, isDeliveryMode } = cx.input;
  const st = cx.state;
    if (!isDeliveryMode) {
        log('Quality checklist skipped — delivery mode only (most items need P7/P8 output that does not exist yet outside delivery mode).');
        return null;
    }
    return safeAgent(`Quality checklist — compare this run's phase outputs against the full method checklist (Part 3, sections A-I) below, verbatim.\n\n${QUALITY_CHECKLIST_TEXT}\n\nPhase outputs so far:\nP4 personas/exit-state: ${JSON.stringify(st.personaContext)}\nP5 pre-mortem: ${JSON.stringify(st.premortem)}\nP6 single claim: ${st.claim || '[none]'}\nP7 load-bearing/coherence: ${JSON.stringify(st.loadBearing)}\nP7½ instruction stress test: ${JSON.stringify(st.instructionStressTest)}\nP8 structure/timing: ${JSON.stringify(st.structureTiming)}\nP8¾ deck craft: ${JSON.stringify(st.deckCraft)}\nP9 title/abstract: ${JSON.stringify(st.titleAbstract)}\nP10 persona reviews: ${JSON.stringify(st.personaReviews)}\ndryRunFindings supplied by the caller: ${JSON.stringify(dryRunFindings)}\n\nFor every item, set status to 'satisfied' (clearly met, cite evidence from the outputs above), 'waived' (consciously not done, state waivedReason), or 'open'. Items only a human can confirm from outside this run (e.g. "rung 3 executed", "clarifying-question count measured") default to 'open' UNLESS dryRunFindings above provides evidence they were actually done — then cite that evidence and set 'satisfied'.\n\n${EVIDENCE_RULES}`, { schema: CHECKLIST_SCHEMA, phase: 'Synthesis', label: 'Quality checklist' });
}

export async function runP11Plan(cx: Ctx) {
  const { safeAgent } = cx;
  const { EVIDENCE_RULES, conferenceName, eventDate, format, hasLiveDemo, language } = cx.input;
  const st = cx.state;
    const riskiestExercise: Data = st.premortem && st.premortem.failureModes && st.premortem.failureModes.length
        ? st.premortem.failureModes[0].mode
        : (st.personaContext.personas && st.personaContext.personas[0] ? st.personaContext.personas[0].canNowSentence : null);
    const demoFallback: Data = hasLiveDemo && st.premortem && st.premortem.liveDemoFailureMode
        ? st.premortem.liveDemoFailureMode.countermeasure
        : null;
    const eventDateInstruction: Data = eventDate
        ? `\n\nThe event date is: ${eventDate}. Use this to suggest relative timing for each rung (e.g. "about two weeks before the talk"). Do NOT compute exact calendar dates — just use relative language anchored to this date.`
        : '\n\nNo event date was supplied. Use sequence-relative timing for each rung (e.g. "before the minute plan is final", "after the deck exists") rather than inventing dates.';
    const demoPlanLine: Data = demoFallback ? `\nLive demo fallback plan: ${demoFallback}` : '';
    const targetHitRate: Data = st.loadBearing?.diagnosticExercise?.targetHitRate ?? null;
    const targetHitRateLine: Data = targetHitRate ? ` (P7's stated target: ${targetHitRate})` : ' (no P7 target available — state a reasonable one)';
    return safeAgent(`P11 — structured dry-run plan for a ${format} at "${conferenceName}".\n\nThe method's dry-run ladder has exactly 4 rungs of increasing cost/fidelity:\n1. Alone on paper, full session, stopwatch, everything spoken aloud\n2. Talk-aloud with an AI on the riskiest section\n3. 3-4 real people on the ONE riskiest exercise only (not the whole session)\n4. Full run with a real audience\n\nRiskiest exercise/mechanism signal: ${riskiestExercise || '(none identified — use generic descriptions)'}${demoPlanLine}${eventDateInstruction}\n\nFor each rung, state what specifically to test (grounded in THIS design's riskiest elements, not generic placeholders) and suggested timing. Rung 3 MUST reference the specific riskiest exercise, not "test the exercise".\n\nAlso populate instrumentation, from the method's own "Instrumentation to build in" list: clarifying questions per exercise (target: under two), artifacts actually completed tracking, hit rate against the P7 target${targetHitRateLine}, a one-question exit prompt, and follow-up opt-in.\n\n${EVIDENCE_RULES}\n\nWrite the output in the language: ${language}.`, { schema: DRY_RUN_PLAN_SCHEMA, phase: 'Synthesis', label: 'P11 dry-run plan' });
}
