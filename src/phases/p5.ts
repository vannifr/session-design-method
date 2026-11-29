import type { Ctx } from '../core/ctx';
import type { Data } from '../core/types';

export async function runP5(cx: Ctx) {
  const { safeAgent } = cx;
  const { conferenceName, format, hasLiveDemo } = cx.input;
  const st = cx.state;
    const premortemSchema: Data = {
        type: 'object',
        properties: {
            failureModes: {
                type: 'array',
                items: {
                    type: 'object',
                    properties: {
                        mode: { type: 'string' },
                        countermeasure: { type: 'string' },
                        countermeasureVisibleInDesign: { type: 'boolean' },
                    },
                    required: ['mode', 'countermeasure', 'countermeasureVisibleInDesign'],
                },
            },
            ...(hasLiveDemo ? {
                liveDemoFailureMode: {
                    type: 'object',
                    properties: {
                        mode: { type: 'string' },
                        countermeasure: { type: 'string' },
                        fallbackPlanExists: { type: 'boolean' },
                    },
                    required: ['mode', 'countermeasure', 'fallbackPlanExists'],
                },
            } : {}),
        },
        required: ['failureModes', ...(hasLiveDemo ? ['liveDemoFailureMode'] : [])],
    };
    const liveDemoInstruction: Data = hasLiveDemo
        ? '\n\nThis session includes a LIVE DEMO. You MUST additionally consider: (a) the underlying service/API/model being unreachable or slow during the live slot; (b) the model producing an unexpected or embarrassing live answer that did not occur in rehearsal; (c) venue AV/laptop incompatibility (wrong adapter, no audio out, resolution mismatch). For each, state a concrete fallback plan — not "have a backup plan" as a bare phrase, but a specific alternative: e.g. a recorded video of the same demo ready to play, or a scripted sentence the speaker says before cutting to the recording. Fill in liveDemoFailureMode separately from the generic failureModes array.'
        : '';
    return safeAgent(`P5 — pre-mortem for a ${format} at "${conferenceName}". Assume this session gets a mediocre rating; generate reasons BEFORE structure is finalized.\n\nPersonas/exit-state (P4): ${JSON.stringify(st.personaContext)}${liveDemoInstruction}\n\nCheck explicitly: discovery/insight doesn't fire; difficulty miscalibrated either way; timing overrun eats the close; instruction ambiguity; indistinguishable from similar sessions; ends on doom without agency; language/jargon excludes part of the room; one visible expert breaks the premise; design fails to scale at the likely headcount. For each applicable mode, state whether a countermeasure is already visible in personaContext or still missing.`, { schema: premortemSchema, phase: 'Design', label: 'P5 pre-mortem' });
}
