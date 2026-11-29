import type { Ctx } from '../core/ctx';
import type { Data } from '../core/types';
import { PERSONA_REVIEW_SCHEMA } from '../schemas/schemas';

export async function runP10(cx: Ctx, personas: Data) {
  const { log, runParallelSafe, safeAgent } = cx;
  const { conferenceName, evidenceTextBlock, format, isDeliveryMode } = cx.input;
  const st = cx.state;
    const reviewPersonas: Data = [...(personas || []), { name: 'Programme committee (cutting a large field down)' }];
    if ((personas || []).length < 4)
        log(`P10 — only ${(personas || []).length} persona(s) available (method wants primary+secondary personas, minimum ~5 readers with committee) — reviewing all of them, none dropped, but consider whether P4 should name more.`);
    const minutePlanContent: Data = st.artifactState.minutePlan ? st.artifactState.minutePlan.content : '[not built yet]';
    const exercisesContent: Data = st.artifactState.exercises ? st.artifactState.exercises.content : '[not built yet]';
    const builtSessionInstruction: Data = isDeliveryMode
        ? `\n\nMinute plan (P8): ${minutePlanContent}\nExercises (P7): ${exercisesContent}\n\nThis session has been BUILT, not just proposed — review the actual minute plan and exercises above, not just the title/abstract. Estimate, in role, how long each block actually took you to work through. Simulation is honest about its limits: AI personas are more articulate, more cooperative and more engaged than real people — read your own simulated timings as roughly 1.5x optimistic, and treat your own simulated mild objections as sharper in a real room.`
        : '';
    const results = await runParallelSafe(reviewPersonas.map((p: Data) => () => {
        const worryLine: Data = p.privateWorry ? ` (private worry: ${p.privateWorry})` : '';
        return safeAgent(`P10 — simulate a persona review for a ${format} at "${conferenceName}". Reviewing AS: ${p.name}${worryLine}. Bring your own interest and honest reasons to say no — real reviewers are less cooperative and less articulate than a default AI persona; lean skeptical, not agreeable.\n\nSingle claim (P6): ${st.claim || '[none passed gate]'}\nTitle/abstract (P9): ${JSON.stringify(st.titleAbstract)}\nLoad-bearing + coherence (P7): ${JSON.stringify(st.loadBearing)}\nPre-mortem (P5): ${JSON.stringify(st.premortem)}${builtSessionInstruction}\n\nProduce a findings table: finding, source, severity, action, and which phase it routes back to per the method's feedback-edge table (e.g. not-differentiated → P3; persona conflict → P4; format/audience mismatch → P1; miscalibrated exercise → P7; instruction test changes timing → P8; discovery doesn't fire → P7; demo failure mode not addressed → P5). Use "none" if nothing routes anywhere. End with an accept/reject prediction and why.${evidenceTextBlock}`, { schema: PERSONA_REVIEW_SCHEMA, phase: 'Validation', label: `P10 review: ${p.name}` });
    }));
    return results.filter(Boolean);
}
