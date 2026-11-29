import { NO_FILE_WRITE_RULE } from '../../core/constants';
import type { Ctx } from '../../core/ctx';
import type { Data } from '../../core/types';
import { ARC_MECHANICAL_CHECKS, ARC_OPTIONAL_MECHANICAL_CHECKS, arcBlockTexts, arcChecksForDepth, arcNormalize, buildArcGuardOutput, buildArcGuardPrompt, verifyJudgedResult } from '../../gates/arc-guard';
import { isValidAssumption } from '../../gates/assumptions';
import { ARC_GUARD_JUDGED_SCHEMA, ASSUMPTIONS_SCHEMA } from '../../schemas/schemas';

export async function runArcGuard(cx: Ctx, increment: Data) {
  const { log, safeAgent } = cx;
  const { EVIDENCE_RULES, arcGuardInput, language, sliceContentMinutes } = cx.input;
    const depth = increment.depth;
    const checks = arcChecksForDepth(depth, arcGuardInput);
    const ctx: Data = {
        blocks: increment.blocks || [],
        slideTitles: increment.slideTitles || [],
        contentMinutes: sliceContentMinutes,
        cutProposals: increment.cutProposals || [],
        audienceRoles: arcGuardInput.audienceRoles,
        coreSentences: arcGuardInput.coreSentences,
        conceptRanks: arcGuardInput.conceptRanks,
    };
    const judged = checks.filter((c: Data) => c.kind === 'judged');
    const raw = await safeAgent(buildArcGuardPrompt(increment, judged, arcGuardInput, `${NO_FILE_WRITE_RULE}\n\n${EVIDENCE_RULES}\n\nWrite the output in the language: ${language}.`), { schema: ARC_GUARD_JUDGED_SCHEMA, phase: 'Design', label: 'Slice arc guard', agentType: 'session-designer-readonly' });
    const rawById: Map<Data, Data> = new Map((raw?.results || []).map((r: Data) => [r.id, r]));
    const quoteSource = ctx.blocks.flatMap(arcBlockTexts).map(arcNormalize);
    const results = checks.map((c: Data) => (c.kind === 'mechanical'
        ? { id: c.id, technique: c.technique, ...(ARC_MECHANICAL_CHECKS[c.id] || ARC_OPTIONAL_MECHANICAL_CHECKS[c.id])(ctx) }
        : verifyJudgedResult(c, rawById.get(c.id), quoteSource)));
    const guard = buildArcGuardOutput(depth, { ...increment, blocks: ctx.blocks }, arcGuardInput, results);
    log(`Arc guard: counts ${JSON.stringify({ depth, checks: results.length, agentCalls: 1, pass: results.filter((r: Data) => r.status === 'pass').length, fail: results.filter((r: Data) => r.status === 'fail').length, open: results.filter((r: Data) => r.status === 'open').length })}.`);
    return guard;
}

function assumptionRegisterPrompt(cx: Ctx, increment: Data, prior: Data) {
  const { EVIDENCE_RULES, audienceContextText, conferenceName, format, language, sliceEffectiveDepth } = cx.input;
    const priorLines = prior.map((a: Data) => `- ${a.id}: ${a.statement}`).join('\n');
    const priorBlock: Data = prior.length ? `\n\nAssumptions already listed (do not repeat them):\n${priorLines}` : '';
    const shown = JSON.stringify({ blocks: increment.blocks, slideTitles: increment.slideTitles });
    return `List the assumptions this ${sliceEffectiveDepth}-depth increment of a ${format} at "${conferenceName}" rests on, about the audience (size and mix of roles, mood, pain points, what they already know or do) and about the content (what we claim without a first-hand source). Per assumption give a short id, about ('audience' or 'content'), the statement, ONE test question, and the way to test it: 'client' (the organiser or client can answer), 'source' (a source can answer) or 'dry-run' (only a rehearsal shows it). Only real assumptions the increment depends on, never a status and never an invented answer.\n\nIncrement: ${shown}\n\nAudience context: ${audienceContextText}${priorBlock}\n\n${NO_FILE_WRITE_RULE}\n\n${EVIDENCE_RULES}\n\nWrite the output in the language: ${language}.`;
}

function mergeAssumptions(cx: Ctx, prior: Data, returned: Data) {
  const { log } = cx;
  const { assumptionEngagement, assumptionResultsById } = cx.input;
    const items: Map<Data, Data> = new Map(prior.filter((a: Data) => a && typeof a.id === 'string').map((a: Data) => [a.id, { ...a }]));
    let dropped: Data = 0;
    for (const a of returned) {
        if (!isValidAssumption(a)) {
            dropped++;
            continue;
        }
        if (items.has(a.id))
            continue;
        const moved = a.testWay === 'client' && assumptionEngagement === 'none';
        if (moved)
            log(`Assumption register: no external party (engagement none) — assumption ${a.id} moved from client to dry-run.`);
        items.set(a.id, { id: a.id, about: a.about, statement: a.statement, testQuestion: a.testQuestion.trim(), testWay: moved ? 'dry-run' : a.testWay, status: 'open' });
    }
    const list = [...items.values()].map((a: Data) => {
        const result = assumptionResultsById.get(a.id);
        return result ? { ...a, status: result.status, evidence: result.evidence } : a;
    });
    return { list, dropped };
}

function assumptionReminder(cx: Ctx, clientOpen: Data) {
  const { assumptionEngagement } = cx.input;
    const who: Data = assumptionEngagement === 'booking' ? 'client' : 'organiser';
    if (clientOpen.length)
        return `The ${who} has not yet been asked about ${clientOpen.length} open assumption(s); put the client questions to them before going deeper.`;
    return `The skeleton has not yet been shown to the ${who}; ask for their feedback before going deeper.`;
}

export async function runAssumptionRegister(cx: Ctx, increment: Data) {
  const { log, safeAgent } = cx;
  const { assumptionClientConsulted, assumptionEngagement, slicePriorIncrement } = cx.input;
    const prior: Data = (slicePriorIncrement && Array.isArray(slicePriorIncrement.assumptions)) ? slicePriorIncrement.assumptions : [];
    const raw = await safeAgent(assumptionRegisterPrompt(cx, increment, prior), { schema: ASSUMPTIONS_SCHEMA, phase: 'Design', label: 'Slice assumptions', agentType: 'session-designer-readonly' });
    const { list, dropped } = mergeAssumptions(cx, prior, raw?.assumptions || []);
    increment.assumptions = list;
    const clientOpen = list.filter((a: Data) => a.testWay === 'client' && a.status === 'open');
    const remind = assumptionEngagement !== 'none' && !assumptionClientConsulted && (clientOpen.length > 0 || increment.depth === 'dirt');
    if (remind) {
        increment.humanGate.reminder = assumptionReminder(cx, clientOpen);
        increment.humanGate.clientQuestions = clientOpen.map((a: Data) => a.testQuestion);
    }
    const openCount = list.filter((a: Data) => a.status === 'open').length;
    log(`Assumption register: counts ${JSON.stringify({ depth: increment.depth, assumptions: list.length, open: openCount, dropped, agentCalls: 1, reminder: remind })}.`);
}
