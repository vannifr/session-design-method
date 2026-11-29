import type { Ctx } from '../core/ctx';
import type { Data } from '../core/types';
import { buildLoadBearingSchema, buildP7HalfSchema } from '../schemas/schemas';

export async function runP7(cx: Ctx, revisionFeedback: Data) {
  const { safeAgent } = cx;
  const { EVIDENCE_RULES, conferenceName, evidenceTextBlock, exerciseInstructionsText, format, isDeliveryMode, language, p0IsStructured, p0Text, sessionConceptBlock } = cx.input;
  const st = cx.state;
    const LOAD_BEARING_SCHEMA = buildLoadBearingSchema(isDeliveryMode);
    const revisionFeedbackLine: Data = revisionFeedback ? `Revision feedback from validation: ${revisionFeedback}` : '';
    const p0CategoryInstruction: Data = p0IsStructured
        ? ' The speaker inventory above is structured into the method\'s nine P0 categories — name explicitly which category (e.g. "deepExpertise", "firstHandStories") the load-bearing block draws on, as part of sitsInSpeakersStrongestAreaReason.'
        : '';
    const priorExercise: Data = st.artifactState.exercises ? st.artifactState.exercises.content : exerciseInstructionsText;
    const exerciseReworkLine: Data = priorExercise
        ? ` Rework this existing material rather than starting from zero, and report exerciseArtifact.changes (one entry per change, {summary, reason}):\n\n${priorExercise}`
        : ' Nothing exists yet — generate from scratch and set exerciseArtifact.changes to [{"summary":"generated from scratch","reason":"no draft was supplied"}].';
    const deliveryInstruction: Data = isDeliveryMode
        ? `\n\nThis run is in DELIVERY mode — design the session, don't just audit it. Produce a block structure: an array of blocks, each with a purpose, durationMinutes, the learningMechanisms (from the same 8-item enum) it uses, and tracesToClaimHow. Confirm the load-bearing assignment and the four coherence checks against THIS generated structure, not asserted in the abstract. When the load-bearing block requires a diagnostic exercise, also produce diagnosticExercise: graded difficulty variants, decoys (items that look wrong but are correct), a no-humiliation framing sentence stated up front, and a target hit rate (e.g. "finds 2-4 of 6") — set diagnosticExercise to null if the load-bearing block isn't a diagnostic exercise. Then produce the exercises artifact itself (exerciseArtifact.content): the exercise material and participant-facing instructions in full.${exerciseReworkLine}\n\nWrite exerciseArtifact.content in the language: ${language}.`
        : '';
    return safeAgent(`P7 — load-bearing assignment and coherence checks, for a ${format} at "${conferenceName}".\n\nSpeaker inventory (P0): ${p0Text()}\nSingle claim (P6): ${st.claim || '[no claim passed the gate]'}\nPersonas (P4): ${JSON.stringify(st.personaContext)}\nPre-mortem (P5): ${JSON.stringify(st.premortem)}\n${revisionFeedbackLine}\n\nName the load-bearing block and confirm honestly whether it sits in the speaker's STRONGEST area.${p0CategoryInstruction} If not, say so plainly and recommend what to shift it to — do not settle for a transparency-disclaimer fix if a structural fix is what's actually needed. Then run the four coherence checks: claim-instrument level match; learning logic named accurately; format-payload match (evidence is the payload in talks, experience in workshops); traceability of every element back to the claim.\n\nThen select which of these eight learning mechanisms are present in the current design (use these exact strings, do not invent new names): prediction-before-reveal, concrete-before-abstract, written-generation-before-verbal, one-retrieval-moment, one-artifact-in-own-handwriting, commitment-with-date-and-named-person, counter-evidence-delivered-by-speaker, hard-number-cap. Fill learningMechanismsPresent with the ones that apply. Set commitmentMechanismPresent to true ONLY if learningMechanismsPresent contains "commitment-with-date-and-named-person" OR "counter-evidence-delivered-by-speaker" — either one satisfies it. If commitmentMechanismPresent is false, recommendation MUST state a concrete one-sentence fix (e.g. "add one line to the closing block: each attendee writes the name of one teammate they will show their worksheet to by Friday") — not a vague "consider adding a commitment device".${deliveryInstruction}${sessionConceptBlock}${evidenceTextBlock}\n\n${EVIDENCE_RULES}`, { schema: LOAD_BEARING_SCHEMA, phase: 'Design', label: 'P7 load-bearing + coherence' });
}

export async function runP7Half(cx: Ctx) {
  const { log, safeAgent } = cx;
  const { exerciseInstructionsText, isDeliveryMode } = cx.input;
  const st = cx.state;
    const exercisesContentIfAvailable: Data = st.artifactState.exercises ? st.artifactState.exercises.content : null;
    const instructionsToStressTest: Data = isDeliveryMode
        ? exercisesContentIfAvailable
        : exerciseInstructionsText;
    if (!instructionsToStressTest) {
        log('P7½ skipped — no exercise instructions available yet (no exerciseInstructionsText supplied, and delivery mode has not generated any).');
        return null;
    }
    const P7HALF_SCHEMA = buildP7HalfSchema(isDeliveryMode);
    const mismatchInstruction: Data = isDeliveryMode
        ? ' Additionally: does what these instructions actually measure still sit at the level the single claim (P6) asserts? If not, set measurementClaimMismatch.found to true and explain in note — set unmeasurableInThisFormat to true only if the claim cannot be measured in this format AT ALL (routes back further, to P6, rather than to a P7 exercise-design fix).'
        : '';
    const result = await safeAgent(`P7½ — read every instruction below as literally and uncharitably as a real participant would, BEFORE any minute plan is trusted.\n\nInstructions:\n\n${instructionsToStressTest}\n\nSingle claim (P6): ${st.claim || '[none passed gate]'}\n\nCheck for: undefined thresholds ("good enough"); two questions folded into one sentence; negations that prime what they forbid; caps that destroy the measurement; reading time hidden inside a timebox; missing decision rules; unstated output destination; unstated materials-per-person. Estimate the timing impact in minutes if these are fixed vs. as-is.${mismatchInstruction}`, { schema: P7HALF_SCHEMA, phase: 'Design', label: 'P7½ instruction stress test' });
    if (!result) {
        log('P7½ — agent call failed (likely rate limit). Instruction stress test not run; treat P8 timing as unverified.');
    }
    else if (!result.passesGate) {
        log(`P7½ found issues — timing impact ~${result.timingImpactMinutes ?? '?'} min. Any minute plan review (P8) below accounts for this.`);
    }
    return result;
}
