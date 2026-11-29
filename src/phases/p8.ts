import { applyArtifactGeneration } from '../core/artifacts';
import type { Ctx } from '../core/ctx';
import { reworkOrScratchLine } from '../core/helpers';
import type { Data } from '../core/types';
import { ARTIFACT_GENERATION_SCHEMA, DECK_SCHEMA, P8_SCHEMA } from '../schemas/schemas';

export async function runP8(cx: Ctx, revisionFeedback: Data) {
  const { log, safeAgent } = cx;
  const { EVIDENCE_RULES, conferenceName, format, isDeliveryMode, language, minutePlanDraftText } = cx.input;
  const st = cx.state;
    if (!isDeliveryMode && !minutePlanDraftText) {
        log('P8 skipped — no minutePlanDraftText supplied; only runnable once a minute plan exists.');
        return null;
    }
    const stressTestLine: Data = st.instructionStressTest ? `P7½ instruction stress test found: ${JSON.stringify(st.instructionStressTest)}` : '';
    let minutePlanText: Data = minutePlanDraftText;
    if (isDeliveryMode) {
        const priorPlan: Data = st.artifactState.minutePlan ? st.artifactState.minutePlan.content : minutePlanDraftText;
        const revisionFeedbackLine: Data = revisionFeedback ? `Revision feedback from validation: ${revisionFeedback}` : '';
        const reworkLine = reworkOrScratchLine(priorPlan, 'changes');
        const generated = await safeAgent(`P8 — generate a minute plan for a ${format} at "${conferenceName}", covering every method requirement: totals under the slot; instruction time at 2-3x a naive estimate; closing block immovable with a pre-written compression order; named buffer (not hidden slack); slot variants for the shortest and longest plausible slot; a scaling check at low and high plausible headcount; a movement layer wrapped around, never inside, any measurement; language design (comprehension/production gap, artifact language decided against who reads it); hybrid handling for any room-only interaction; a complete materials list with spares; no internet/tool/demo dependency unless unavoidable.\n\nBlock structure (P7): ${JSON.stringify(st.loadBearing?.blocks)}\n${stressTestLine}\n${revisionFeedbackLine}${reworkLine}\n\n${EVIDENCE_RULES}\n\nWrite content in the language: ${language}.`, { schema: ARTIFACT_GENERATION_SCHEMA, phase: 'Design', label: 'P8 minute plan generation' });
        if (!generated) {
            log('P8 — minute plan generation call failed (likely rate limit). Structure/timing review not run.');
            return null;
        }
        applyArtifactGeneration(cx, 'minutePlan', 'minutePlan', generated, !!priorPlan);
        minutePlanText = generated.content;
    }
    const result = await safeAgent(`P8 — structure and timing review for a ${format} at "${conferenceName}".\n\nMinute plan draft:\n\n${minutePlanText}\n${stressTestLine}\n\nCheck: is instruction time budgeted at roughly 2-3x a naive estimate; is the closing block treated as immovable with a pre-written compression order (not left to timing pressure to decide); is there a named buffer (not hidden slack); is a scaling check done at both the low and high plausible headcount; is language design addressed (comprehension/production gap, artifact language decided against who reads it); is hybrid/remote handling addressed for any room-only interaction; is the materials list complete with spares (materialsListComplete); is there no internet/tool/demo dependency unless unavoidable (noUnavoidableDependency).`, { schema: P8_SCHEMA, phase: 'Design', label: 'P8 structure + timing' });
    if (!result) {
        log('P8 — agent call failed (likely rate limit). Structure/timing review not run.');
    }
    else if (!result.passesGate) {
        log(`P8 found issues: ${(result.issues || []).join('; ')}`);
    }
    return result;
}

export async function runP8Q(cx: Ctx, revisionFeedback: Data) {
  const { log, safeAgent } = cx;
  const { EVIDENCE_RULES, conferenceName, deckOutlineText, format, hasLiveDemo, isDeliveryMode, language } = cx.input;
  const st = cx.state;
    if (!isDeliveryMode && !deckOutlineText) {
        log('P8¾ skipped — no deckOutlineText supplied; only runnable once a deck outline exists.');
        return null;
    }
    const demoFallbackInstruction: Data = hasLiveDemo && st.premortem && st.premortem.liveDemoFailureMode
        ? `\n\nThis session includes a live demo with a fallback plan (from P5): "${st.premortem.liveDemoFailureMode.countermeasure}". Check whether this fallback (e.g. a backup video slide, a scripted acknowledgment sentence) is represented anywhere in the deck outline. Set demoFallbackRepresented to false and add an issues entry if it is entirely absent.`
        : '';
    let deckOutlineForReview: Data = deckOutlineText;
    if (isDeliveryMode) {
        const priorDeck: Data = st.artifactState.deckOutline ? st.artifactState.deckOutline.content : deckOutlineText;
        const revisionFeedbackLine: Data = revisionFeedback ? `Revision feedback from validation: ${revisionFeedback}` : '';
        const reworkLine = reworkOrScratchLine(priorDeck, 'changes');
        const generated = await safeAgent(`P8¾ — generate a slide-by-slide deck outline for a ${format} at "${conferenceName}", FROM the P8 minute plan.\n\nMinute plan (P8): ${st.artifactState.minutePlan ? st.artifactState.minutePlan.content : '[not available]'}\nSingle claim (P6): ${st.claim || '[none passed gate]'}\n${revisionFeedbackLine}${reworkLine}\n\n${EVIDENCE_RULES}\n\nWrite content in the language: ${language}.`, { schema: ARTIFACT_GENERATION_SCHEMA, phase: 'Design', label: 'P8¾ deck outline generation' });
        if (!generated) {
            log('P8¾ — deck outline generation call failed (likely rate limit). Deck craft check not run.');
            return null;
        }
        applyArtifactGeneration(cx, 'deckOutline', 'deckOutline', generated, !!priorDeck);
        deckOutlineForReview = generated.content;
    }
    const result = await safeAgent(`P8¾ — deck/visual craft check for a ${format} at "${conferenceName}".\n\nDeck outline:\n\n${deckOutlineForReview}\n\nSingle claim (P6): ${st.claim || '[none passed gate]'}${demoFallbackInstruction}\n\nFrom this text outline: (a) count total slides and flag any that look bullet-heavy/text-dense from the description (fill highDensitySlides with slide identifiers or descriptions); (b) confirm whether the P6 single claim (or a close paraphrase) appears somewhere prominent — title slide, section break, closing slide — and name where (claimAnchorLocation), or set claimVisuallyAnchored: false and claimAnchorLocation to null if absent; (c) flag any accessibility concern visible from the outline text itself (e.g. "red/green chart" with no alt description, dense multi-column layouts); (d) estimate passesGate based on whether the deck is reasonably well-crafted for a conference setting.`, { schema: DECK_SCHEMA, phase: 'Design', label: 'P8¾ — deck/visual craft check' });
    if (!result) {
        log('P8¾ — agent call failed (likely rate limit). Deck craft check not run.');
    }
    else if (!result.passesGate) {
        log(`P8¾ found issues: ${(result.issues || []).join('; ')}`);
    }
    return result;
}
