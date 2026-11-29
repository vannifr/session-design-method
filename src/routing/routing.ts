import type { Data } from '../core/types'
import { MINING_MIN_PATTERN_SOURCES, MINING_TARGET_KINDS, SLICE_DEPTH_ORDER } from '../core/constants'

export function computeEffectiveSliceDepthIndex(requestedDepth: Data, priorIncrement: Data) {
    const requestedIndex = SLICE_DEPTH_ORDER.indexOf(requestedDepth);
    if (!priorIncrement || typeof priorIncrement.depth !== 'string')
        return { depthIndex: requestedIndex, refused: [] };
    const priorIndex = SLICE_DEPTH_ORDER.indexOf(priorIncrement.depth);
    if (priorIndex < 0 || requestedIndex <= priorIndex + 1)
        return { depthIndex: requestedIndex, refused: [] };
    const cappedIndex = priorIndex + 1;
    const refused = (priorIncrement.blocks || []).map((b: Data) => ({
        id: b.id,
        name: b.name,
        reason: `requested depth '${requestedDepth}' would skip from '${priorIncrement.depth}' directly — blocks may only be raised one depth at a time; capped at '${SLICE_DEPTH_ORDER[cappedIndex]}' instead`,
    }));
    return { depthIndex: cappedIndex, refused };
}

export function serializeSliceIncrementForHighway(priorIncrement: Data) {
    const blocks: Data = priorIncrement.blocks || [];
    const exercises = blocks.map((b: Data) => `## ${b.name}\n${b.exerciseMaterial || b.slideText || b.line || ''}`).join('\n\n');
    const minutePlan = blocks
        .map((b: Data) => {
        const timing: Data = Array.isArray(b.durationRange) ? b.durationRange[0] + '-' + b.durationRange[1] + ' min' : '(no timing)';
        return `- ${b.name}: ${timing} — ${b.line || ''}`;
    })
        .join('\n');
    const deckOutline = (priorIncrement.slideTitles || []).map((t: Data, i: Data) => `Slide ${i + 1}: ${t}`).join('\n');
    return { exercises, minutePlan, deckOutline };
}

export function routeForDryRunFinding(f: Data) {
    if (f.category === 'other' || f.category === 'cut')
        return 'none';
    if (f.rung === 3 && f.category === 'difficulty-miscalibrated')
        return 'P7';
    if (f.rung === 3 && f.category === 'discovery-doesnt-fire')
        return 'P6';
    if (f.rung === 4 && f.category === 'timing-overrun')
        return 'P8';
    return 'none';
}

export function bumpArtifactVersion(v: Data) {
    const m = /^v(\d+)\.(\d+)$/.exec(v || '');
    if (!m)
        return 'v0.2';
    return `v${m[1]}.${Number(m[2]) + 1}`;
}

export function miningText(v: Data) {
    if (v === undefined || v === null)
        return '';
    return typeof v === 'string' ? v.trim() : JSON.stringify(v);
}

export function miningItemProblem(item: Data, n: Data, maxItems: Data, needsPatternSources: Data) {
    if (n >= maxItems)
        return { stage: 'lens-overflow', reason: `lens returned more than ${maxItems} items` };
    if (!item.targetMoment || !MINING_TARGET_KINDS.includes(item.targetMoment.kind))
        return { stage: 'no-target-moment', reason: 'item names no valid target moment' };
    if (!Array.isArray(item.quotes) || !item.quotes.length)
        return { stage: 'no-quote', reason: 'item carries no quote to verify' };
    if (needsPatternSources && new Set(item.quotes.map((q: Data) => q.file)).size < MINING_MIN_PATTERN_SOURCES)
        return { stage: 'pattern-sources', reason: `pattern is not backed by quotes from at least ${MINING_MIN_PATTERN_SOURCES} distinct source files` };
    return null;
}

export function buildVerifySections(ranked: Data, qaGaps: Data) {
    const byLens = (id: Data) => ranked.filter((c: Data) => c.lens === id).map((c: Data) => ({ id: c.id, ...c.item }));
    return {
        counterArguments: byLens('steelman'),
        qaList: byLens('personas'),
        qaGaps,
        patterns: byLens('patterns'),
        dryRunNote: 'Persona questions prepare the human dry-run; they never replace it.',
    };
}

