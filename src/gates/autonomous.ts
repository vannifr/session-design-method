import type { Data } from '../core/types'
import { AUTONOMOUS_ELIGIBLE_DEPTHS, ENGAGEMENT_VALUES, EVIDENCE_MARKER_PATTERN, YOU_KINDS, MINING_MAX_GAPS, SLICE_DEPTH_ORDER } from '../core/constants'
import { ARC_SEGMENTS, guardReasons } from './arc-guard'

export function buildWebResearchNeeded(reportedGaps: Data, namedGaps: Data) {
    const gaps: Data = [...new Set(reportedGaps.filter((g: Data) => typeof g === 'string' && g.trim()))];
    if (!gaps.length)
        return null;
    const suggestedEvidenceGaps = gaps.filter((g: Data) => !namedGaps.includes(g)).slice(0, MINING_MAX_GAPS);
    return { gaps, suggestedEvidenceGaps, note: 'These gaps need web research outside the lenses (read-only, no web access); nothing was searched. Pass suggestedEvidenceGaps as args.evidenceGaps in the next run so phase 0 proposes candidate sources for your approval.' };
}

const isPlainObject = (v: Data) => !!v && typeof v === 'object' && !Array.isArray(v);

const isFilledString = (v: Data) => typeof v === 'string' && v.trim().length > 0;

function collectStrings(value: Data, out: Data, level: Data) {
    if (level > 8)
        return out;
    if (typeof value === 'string')
        out.push(value);
    else if (Array.isArray(value))
        value.forEach((v: Data) => collectStrings(v, out, level + 1));
    else if (isPlainObject(value))
        Object.values(value).forEach((v: Data) => collectStrings(v, out, level + 1));
    return out;
}

function markersIn(value: Data) {
    return collectStrings(value, [], 0)
        .flatMap((s: Data) => s.match(EVIDENCE_MARKER_PATTERN) || [])
        .map((m: Data) => m.toLowerCase().replace(/\s+/g, ' ').trim());
}

function speakerFacingFields(source: Data, artifactSource: Data) {
    return {
        blocks: source?.blocks,
        slideTitles: source?.slideTitles,
        checkpoints: source?.checkpoints,
        'artifacts.exercises': artifactSource?.exercises,
        'artifacts.minutePlan': artifactSource?.minutePlan,
        'artifacts.deckOutline': artifactSource?.deckOutline,
    };
}

function blockProblem(b: Data, depthIndex: Data) {
    if (!isPlainObject(b))
        return 'a block is not an object';
    for (const f of ['id', 'name', 'line', 'interaction']) {
        if (!isFilledString(b[f]))
            return `block ${b.id} has no ${f}`;
    }
    if (!Array.isArray(b.durationRange) || b.durationRange.length !== 2 || !b.durationRange.every((n: Data) => Number.isFinite(n)))
        return `block ${b.id} has no durationRange`;
    if (depthIndex >= 1 && (!isFilledString(b.sourceLine) || !isFilledString(b.slideText) || !Array.isArray(b.keyLines)))
        return `block ${b.id} lacks the cobblestone fields`;
    return null;
}

function wholeRouteProblem(increment: Data) {
    if (increment.dod?.wholeRoute !== true)
        return 'dod.wholeRoute is not true';
    const blocks = increment.blocks;
    if (!Array.isArray(blocks) || blocks.length < ARC_SEGMENTS.min || blocks.length > ARC_SEGMENTS.max) {
        return `${Array.isArray(blocks) ? blocks.length : 'no'} blocks, expected ${ARC_SEGMENTS.min} to ${ARC_SEGMENTS.max}`;
    }
    const depthIndex = SLICE_DEPTH_ORDER.indexOf(increment.depth);
    for (const b of blocks) {
        const problem = blockProblem(b, depthIndex);
        if (problem)
            return problem;
    }
    return null;
}

function routeAndTimingReasons(increment: Data) {
    const reasons: Data = [];
    if (!AUTONOMOUS_ELIGIBLE_DEPTHS.has(increment.depth))
        reasons.push(`depth ${increment.depth} always needs the speaker`);
    const routeProblem = wholeRouteProblem(increment);
    if (routeProblem)
        reasons.push(`whole route not shown: ${routeProblem}`);
    if (increment.dod?.timingWithinSlot !== true)
        reasons.push('timing gate not met (dod.timingWithinSlot is not true)');
    if (!Array.isArray(increment.cutProposals) || increment.cutProposals.length > 0)
        reasons.push('cut proposal open: a decision for the speaker');
    return reasons;
}

function stateReasons(increment: Data, context: Data) {
    const reasons: Data = [];
    if (!ENGAGEMENT_VALUES.has(context.engagement))
        reasons.push('args.engagement not stated (booking, cfp or none)');
    if (!Array.isArray(increment.assumptions)) {
        reasons.push('assumption register missing (args.assumptions false or the call failed)');
    }
    else {
        const open = increment.assumptions.filter((a: Data) => !a || a.status === 'open');
        if (open.length)
            reasons.push(`${open.length} open assumption(s)`);
    }
    if (increment.humanGate?.reminder)
        reasons.push(`client or organiser not yet consulted: ${increment.humanGate.reminder}`);
    return reasons;
}

function markerReasons(increment: Data, context: Data) {
    const reasons: Data = [];
    const prior = context.priorIncrement;
    const priorGiven = prior !== undefined && prior !== null;
    if (priorGiven && (!isPlainObject(prior) || (prior.blocks !== undefined && !Array.isArray(prior.blocks))))
        reasons.push('args.priorIncrement is malformed');
    const current = speakerFacingFields(increment, context.artifacts);
    const previous: Data = priorGiven && isPlainObject(prior) ? speakerFacingFields(prior, prior.artifacts) : {};
    let markerCount: Data = 0;
    let carriedMarkers: Data = [];
    for (const [field, value] of Object.entries(current)) {
        const found = markersIn(value);
        markerCount += found.length;
        const before: Set<Data> = new Set(markersIn(previous[field]));
        carriedMarkers = carriedMarkers.concat(found.filter((m: Data) => before.has(m)));
    }
    if (markerCount)
        reasons.push(`[EVIDENCE NEEDED] marker present in ${markerCount} place(s), ${carriedMarkers.length} carried over from the prior increment`);
    return { reasons, carriedMarkers };
}

function youReasons(context: Data) {
    if (!Array.isArray(context.pendingYou))
        return ['You list not stated (args.pendingYou missing or not an array)'];
    return context.pendingYou.map((item: Data) => (isPlainObject(item) && YOU_KINDS.has(item.kind)
        ? `You pending: ${item.kind} — ${String(item.note ?? '')}`
        : 'You item invalid (unknown kind or not an object)'));
}

export function computeAutonomousGate(increment: Data, context: Data) {
    const reasons: Data = [];
    let carriedMarkers: Data = [];
    try {
        const markers = markerReasons(increment, context);
        reasons.push(...routeAndTimingReasons(increment), ...guardReasons(increment, context), ...stateReasons(increment, context), ...markers.reasons);
        carriedMarkers = markers.carriedMarkers;
        if (!Array.isArray(increment.refused) || increment.refused.length > 0)
            reasons.push('a requested depth skip was refused');
        if (context.abortedReason)
            reasons.push(`run aborted: ${context.abortedReason}`);
        reasons.push(...youReasons(context));
    }
    catch (err) {
        reasons.push(`gate could not be computed: ${err?.message}`);
    }
    return { required: reasons.length > 0, reasons, carriedMarkers };
}

