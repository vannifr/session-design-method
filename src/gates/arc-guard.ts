import type { Data } from '../core/types'
import { SLICE_DEPTH_ORDER } from '../core/constants'

const ARC_GUARD_CHECKS: Data = [
    { id: 'core-sentence', technique: 1, firstDepth: 'dirt', kind: 'judged', question: 'Is there one core sentence ("if you remember nothing else, remember this") and does every block lead to it?' },
    { id: 'motivation-two-minutes', technique: 2, firstDepth: 'dirt', kind: 'judged', question: 'Does the opening say within two minutes what the problem is and why it concerns this audience?' },
    { id: 'no-agenda-slide', technique: 2, firstDepth: 'dirt', kind: 'mechanical', question: 'No agenda or outline slide up front; signposts along the way instead.' },
    { id: 'arc-alternation', technique: null, firstDepth: 'dirt', kind: 'mechanical', question: 'Do the blocks alternate between what is and what could be, each with the intended feeling (at most four words)?' },
    { id: 'role-coverage', technique: null, firstDepth: 'dirt', kind: 'mechanical', question: 'Is every audience role of args.audienceRoles addressed by at least one block?' },
    { id: 'interaction-moment', technique: 11, firstDepth: 'dirt', kind: 'mechanical', question: 'Is there at least one interaction moment of the real, predict or think kind?' },
    { id: 'segments-with-reset', technique: 13, firstDepth: 'dirt', kind: 'mechanical', question: 'Four to five segments, each ending with a reset?' },
    { id: 'net-minutes', technique: 14, firstDepth: 'dirt', kind: 'mechanical', question: 'Do the net minutes fit contentMinutes, with a cut list when they do not?' },
    { id: 'grounded-personal-moments', technique: 4, firstDepth: 'dirt', kind: 'judged', question: 'Is every personal moment or joke typed (story, humour, self-mockery) and grounded in a registered fact, with no invented scene?' },
    { id: 'signpost-per-boundary', technique: 3, firstDepth: 'cobblestone', kind: 'mechanical', question: 'Does a wegwijzer (a recurring sentence or image) return at every segment boundary?' },
    { id: 'demo-in-steps-fallback', technique: 16, firstDepth: 'cobblestone', kind: 'mechanical', question: 'Does every demo block state a fallback?' },
    { id: 'demo-steps-titled', technique: 17, firstDepth: 'cobblestone', kind: 'judged', question: 'Is every demo split into steps, each with a title and a "what do you see" line?' },
    { id: 'exercise-instruction-time', technique: null, firstDepth: 'cobblestone', kind: 'judged', question: 'Does every exercise have a one-line instruction and a stated time?' },
    { id: 'qa-plan', technique: 15, firstDepth: 'cobblestone', kind: 'judged', question: 'Is there a Q&A plan: where questions are invited and what happens when none come?' },
    { id: 'slide-text-limits', technique: 5, firstDepth: 'asphalt', kind: 'judged', question: 'Do the slide texts stay within the limits of /deckcheck (referred to, not recounted here)?' },
    { id: 'headline-pattern', technique: 7, firstDepth: 'asphalt', kind: 'judged', question: 'Does every slide have a sentence headline plus one bold key insight, per /deckcheck?' },
    { id: 'verbatim-first-sentences', technique: 20, firstDepth: 'asphalt', kind: 'mechanical', question: 'Is the opening scripted verbatim?' },
    { id: 'pace-and-pauses', technique: 18, firstDepth: 'asphalt', kind: 'judged', question: 'Are pace and pauses planned at the moments that carry the claim?' },
    { id: 'notes-free-run-plan', technique: 21, firstDepth: 'asphalt', kind: 'judged', question: 'Is there a plan for notes-free runs (three spread, complete run-throughs)?' },
    { id: 'observation-form', technique: 22, firstDepth: 'highway', kind: 'judged', question: 'Is there an observation form for the human gate (recording, gaze and gestures, tempo)?' },
];

const ARC_RANK_ONE_MIN_SHARE = 0.2;

const ARC_WEIGHT_CHECK: Data = { id: 'weight-vs-minutes', technique: null, firstDepth: 'dirt', kind: 'mechanical', question: 'Does every concept of rank 1 get at least a fifth of the net minutes?' };

const ARC_GUARD_STATUSES: Set<Data> = new Set(['pass', 'fail', 'open']);

const ARC_BEATS: Set<Data> = new Set(['is', 'can']);

const ARC_INTERACTION_KINDS: Set<Data> = new Set(['real', 'predict', 'think']);

const ARC_FEELING_MAX_WORDS = 4;

const ARC_MAX_BEAT_RUN = 2;

function describeCheck(c: Data) {
    const id = c?.id;
    return `${id} (${c?.status})`;
}
export const ARC_SEGMENTS: Data = { min: 4, max: 5 };

const ARC_AGENDA_PATTERN = /\b(agenda|outline|table of contents|program)\b/i;

const ARC_BLOCK_TEXT_FIELDS: Data = ['name', 'line', 'interaction', 'slideText', 'verbatimOpening', 'verbatimClosing', 'demoFallback', 'exerciseMaterial'];

function arcResult(status: Data, evidence: Data, fix: Data = null) {
    return { status, evidence, fix };
}

export function arcChecksForDepth(depth: Data, input: Data = {}) {
    const depthIndex = SLICE_DEPTH_ORDER.indexOf(depth);
    const base = ARC_GUARD_CHECKS.filter((c: Data) => SLICE_DEPTH_ORDER.indexOf(c.firstDepth) <= depthIndex);
    const ranked = Array.isArray(input.conceptRanks) && input.conceptRanks.length ? [ARC_WEIGHT_CHECK] : [];
    const lessons = (Array.isArray(input.lessons) ? input.lessons : [])
        .filter((l: Data) => l && l.check === 'lens' && typeof l.id === 'string' && typeof l.rule === 'string')
        .map((l: Data) => ({ id: `lesson-${l.id}`, technique: null, firstDepth: 'dirt', kind: 'judged', question: l.rule }));
    return [...base, ...ranked, ...lessons];
}

function arcValidFeeling(feeling: Data) {
    if (typeof feeling !== 'string' || !feeling.trim())
        return false;
    return feeling.trim().split(/\s+/).length <= ARC_FEELING_MAX_WORDS;
}

export function arcBlockTexts(block: Data) {
    const lists = [block.keyLines, block.slideTexts].filter(Array.isArray).flat();
    const singles = ARC_BLOCK_TEXT_FIELDS.map((f: Data) => block[f]);
    return [...singles, ...lists].filter((t: Data) => typeof t === 'string' && t.trim());
}

export function arcNormalize(text: Data) {
    return String(text).replace(/\s+/g, ' ').trim().toLowerCase();
}

function arcLongestRun(values: Data) {
    let longest: Data = 0;
    let run: Data = 0;
    values.forEach((v: Data, i: Data) => {
        run = i > 0 && v === values[i - 1] ? run + 1 : 1;
        if (run > longest)
            longest = run;
    });
    return longest;
}

function arcRoleCoverage(blocks: Data, roles: Data) {
    return roles.map((role: Data) => {
        const needle = arcNormalize(role);
        const covering = blocks.filter((b: Data) => arcBlockTexts(b).some((t: Data) => arcNormalize(t).includes(needle))).map((b: Data) => b.id);
        return { role, covered: covering.length > 0, blocks: covering };
    });
}

function guardNetMinutes(ctx: Data) {
    const ranged = ctx.blocks.filter((b: Data) => Array.isArray(b.durationRange));
    if (!ranged.length)
        return arcResult('open', 'no block carries a durationRange');
    const total = ranged.reduce((sum: Data, b: Data) => sum + b.durationRange[1], 0);
    if (total <= ctx.contentMinutes)
        return arcResult('pass', `upper bound ${total} min fits contentMinutes ${ctx.contentMinutes}`);
    const fix: Data = ctx.cutProposals[0] || `cut ${total - ctx.contentMinutes} min: remove whole blocks before trimming interactions`;
    return arcResult('fail', `upper bound ${total} min exceeds contentMinutes ${ctx.contentMinutes}`, fix);
}

function guardWeight(ctx: Data) {
    const ranks: Data = (ctx.conceptRanks || []).filter((r: Data) => r.rank === 1 && Array.isArray(r.blockIds) && r.blockIds.length);
    const ranged = ctx.blocks.filter((b: Data) => Array.isArray(b.durationRange));
    if (!ranks.length || !ranged.length)
        return arcResult('open', 'no rank 1 concept with blockIds, or no block carries a durationRange');
    const total = ranged.reduce((sum: Data, b: Data) => sum + b.durationRange[1], 0);
    const shares = ranks.map((r: Data) => {
        const minutes = ranged.filter((b: Data) => r.blockIds.includes(b.id)).reduce((sum: Data, b: Data) => sum + b.durationRange[1], 0);
        return { concept: r.concept, minutes, share: total ? minutes / total : 0 };
    });
    const low = shares.filter((s: Data) => s.share < ARC_RANK_ONE_MIN_SHARE);
    if (!low.length)
        return arcResult('pass', `every rank 1 concept has at least ${Math.round(ARC_RANK_ONE_MIN_SHARE * 100)}% of the ${total} net minutes`);
    const evidence = low.map((s: Data) => `${s.concept} has ${s.minutes} of ${total} min (${Math.round(s.share * 100)}%)`).join('; ');
    return arcResult('fail', evidence, `give ${low.map((s: Data) => s.concept).join(', ')} at least ${Math.ceil(ARC_RANK_ONE_MIN_SHARE * total)} min or lower its rank`);
}

function guardSegments(ctx: Data) {
    const n = ctx.blocks.length;
    if (!n)
        return arcResult('open', 'no blocks');
    if (n >= ARC_SEGMENTS.min && n <= ARC_SEGMENTS.max)
        return arcResult('pass', `${n} segments`);
    return arcResult('fail', `${n} segments`, `restructure into ${ARC_SEGMENTS.min}-${ARC_SEGMENTS.max} segments, each with a reset`);
}

function guardRoles(ctx: Data) {
    if (!ctx.audienceRoles.length)
        return arcResult('open', 'args.audienceRoles not supplied');
    const missing = arcRoleCoverage(ctx.blocks, ctx.audienceRoles).filter((r: Data) => !r.covered).map((r: Data) => r.role);
    if (!missing.length)
        return arcResult('pass', `all ${ctx.audienceRoles.length} role(s) addressed`);
    return arcResult('fail', `no block addresses: ${missing.join(', ')}`, `address ${missing.join(', ')} explicitly in at least one block`);
}

function guardInteraction(ctx: Data) {
    if (ctx.blocks.some((b: Data) => ARC_INTERACTION_KINDS.has(b.interactionKind)))
        return arcResult('pass', 'at least one block carries a real, predict or think interaction');
    if (!ctx.blocks.some((b: Data) => b.interactionKind !== undefined || b.delivery !== undefined))
        return arcResult('open', 'no block carries delivery or interactionKind');
    return arcResult('fail', 'no block carries an interaction of the real, predict or think kind', 'add one real, predict or think moment, e.g. a hand-raise or a prediction before the reveal');
}

function guardNoAgenda(ctx: Data) {
    const texts = [...ctx.slideTitles, ...ctx.blocks.map((b: Data) => b.name)].filter((t: Data) => typeof t === 'string');
    if (!texts.length)
        return arcResult('open', 'no slide titles or block names');
    const hit = texts.find((t: Data) => ARC_AGENDA_PATTERN.test(t));
    if (hit === undefined)
        return arcResult('pass', 'no agenda or outline slide');
    return arcResult('fail', `agenda-like title: "${hit}"`, 'drop the agenda slide and signpost along the way instead');
}

function guardArc(ctx: Data) {
    const beats = ctx.blocks.map((b: Data) => b.beat);
    if (!ctx.blocks.length || beats.some((b: Data) => !ARC_BEATS.has(b)))
        return arcResult('open', 'not every block carries a beat');
    if (ctx.blocks.some((b: Data) => !arcValidFeeling(b.feeling)))
        return arcResult('open', `not every block carries a feeling of 1-${ARC_FEELING_MAX_WORDS} words`);
    if (!beats.includes('is') || !beats.includes('can'))
        return arcResult('fail', 'the arc never alternates: one beat is missing', 'add the missing beat so the talk moves between what is and what could be');
    const run = arcLongestRun(beats);
    if (run > ARC_MAX_BEAT_RUN)
        return arcResult('fail', `${run} blocks of the same beat in a row`, 'break the run with a block of the other beat');
    return arcResult('pass', 'beats alternate and every block carries a feeling');
}

function guardSignpost(ctx: Data) {
    if (!ctx.coreSentences.length)
        return arcResult('open', 'args.coreSentence not supplied');
    const needles = ctx.coreSentences.map(arcNormalize);
    const missing = ctx.blocks.slice(1).filter((b: Data) => !arcBlockTexts(b).some((t: Data) => needles.some((n: Data) => arcNormalize(t).includes(n))));
    if (!missing.length)
        return arcResult('pass', `the core sentence returns at all ${ctx.blocks.length - 1} segment boundaries`);
    return arcResult('fail', `no wegwijzer at the start of: ${missing.map((b: Data) => b.id).join(', ')}`, `repeat the core sentence at the start of ${missing.map((b: Data) => b.name).join(', ')}`);
}

function guardDemoFallback(ctx: Data) {
    const demos = ctx.blocks.filter((b: Data) => b.isDemoBlock);
    if (!demos.length)
        return arcResult('pass', 'no demo block');
    const bare = demos.filter((b: Data) => !(b.demoCheck?.fallback || b.demoFallback));
    if (!bare.length)
        return arcResult('pass', 'every demo block states a fallback');
    return arcResult('fail', `no fallback for: ${bare.map((b: Data) => b.id).join(', ')}`, 'state what you show when the demo fails (screenshots or a recording)');
}

function guardVerbatimOpening(ctx: Data) {
    const first = ctx.blocks[0];
    if (first?.verbatimOpening === undefined)
        return arcResult('open', 'no verbatimOpening on the first block');
    if (typeof first.verbatimOpening === 'string' && first.verbatimOpening.trim())
        return arcResult('pass', 'the opening is scripted verbatim');
    return arcResult('fail', 'the opening is not scripted verbatim', 'write the first two sentences word for word');
}

export const ARC_MECHANICAL_CHECKS: Data = {
    'no-agenda-slide': guardNoAgenda,
    'arc-alternation': guardArc,
    'role-coverage': guardRoles,
    'interaction-moment': guardInteraction,
    'segments-with-reset': guardSegments,
    'net-minutes': guardNetMinutes,
    'signpost-per-boundary': guardSignpost,
    'demo-in-steps-fallback': guardDemoFallback,
    'verbatim-first-sentences': guardVerbatimOpening,
};

export const ARC_OPTIONAL_MECHANICAL_CHECKS: Data = {
    'weight-vs-minutes': guardWeight,
};

function arcInputBlock(input: Data) {
    const roles: Data = input.audienceRoles.length ? input.audienceRoles.join('; ') : '(not supplied)';
    const core: Data = input.coreSentences.length ? input.coreSentences.join(' | ') : '(not supplied)';
    return `Arc proposal (speaker input): ${input.arcText || '(not supplied)'}\nAudience roles: ${roles}\nCore sentence(s): ${core}`;
}

export function arcGuardInputBlock(input: Data) {
    return `\n\n${arcInputBlock(input)}\nWhere block fields beat ('is' | 'can'), feeling (at most four words), delivery ('story' | 'facilitation' | 'demo' | 'interaction') and interactionKind ('real' | 'predict' | 'think') are applicable, fill them; leave them out rather than invent them.`;
}

export function buildArcGuardPrompt(increment: Data, judged: Data, input: Data, rules: Data) {
    const questions = judged.map((c: Data) => `- ${c.id}: ${c.question}`).join('\n');
    return `Arc and delivery guard, depth '${increment.depth}'. Judge ONLY the checks below against the increment. For each give status pass, fail or open, a short evidence line and, for a fail, one concrete fix.\n\nEvery pass MUST quote in "line" one sentence it relies on, copied verbatim from a block of the increment (line, key lines, slide text, verbatim opening or exercise text). A pass without a verbatim quote counts as open. Never invent a block, a line or a scene; if the increment does not show it, answer open.\n\nChecks:\n${questions}\n\n${arcInputBlock(input)}\n\nIncrement blocks: ${JSON.stringify(increment.blocks)}\nSlide titles: ${JSON.stringify(increment.slideTitles || [])}\n\n${rules}`;
}

export function verifyJudgedResult(check: Data, raw: Data, quoteSource: Data) {
    const base: Data = { id: check.id, technique: check.technique };
    if (!raw || !ARC_GUARD_STATUSES.has(raw.status))
        return { ...base, ...arcResult('open', 'the guard returned no usable result') };
    const evidence: Data = raw.evidence || '';
    if (raw.status === 'fail')
        return { ...base, ...arcResult('fail', evidence, raw.fix || 'no fix given: rework this point') };
    if (raw.status === 'open')
        return { ...base, ...arcResult('open', evidence) };
    const quote = arcNormalize(raw.line || '');
    if (quote && quoteSource.some((t: Data) => t.includes(quote)))
        return { ...base, ...arcResult('pass', `${evidence} [line: "${raw.line.trim()}"]`) };
    return { ...base, ...arcResult('open', `pass without a findable quote from the increment: ${evidence}`) };
}

function arcSuggestedFindings(checks: Data, depth: Data) {
    const rung = SLICE_DEPTH_ORDER.indexOf(depth) + 1;
    return checks
        .filter((c: Data) => c.status === 'fail')
        .map((c: Data) => ({ rung, category: c.id === 'net-minutes' ? 'timing-overrun' : 'other', severity: 'medium', note: `${c.id}: ${c.evidence}. Fix: ${c.fix}` }));
}

export function buildArcGuardOutput(depth: Data, increment: Data, input: Data, checks: Data) {
    const count = (status: Data) => checks.filter((c: Data) => c.status === status).length;
    const roleCoverage: Data = input.audienceRoles.length ? arcRoleCoverage(increment.blocks, input.audienceRoles) : null;
    return {
        depth,
        checks,
        arc: {
            coreSentence: input.coreSentences.length ? input.coreSentences.join(' | ') : null,
            beats: increment.blocks.map((b: Data) => ({ blockId: b.id, beat: b.beat ?? null, feeling: b.feeling ?? null })),
            roleCoverage,
        },
        summary: `${count('pass')} pass, ${count('fail')} fail, ${count('open')} open`,
        suggestedDryRunFindings: arcSuggestedFindings(checks, depth),
    };
}

export function normalizeCoreSentences(raw: Data) {
    const list: Data = Array.isArray(raw) ? raw : [raw];
    return list.filter((s: Data) => typeof s === 'string' && s.trim()).map((s: Data) => s.trim());
}

export function guardReasons(increment: Data, context: Data) {
    const checks = increment.guard?.checks;
    if (!Array.isArray(checks) || checks.length === 0) {
        return [context.guardEnabled ? 'guard missing or unreadable' : 'guard did not run (args.guard is false)'];
    }
    const notPassing = checks.filter((c: Data) => c?.status !== 'pass');
    if (!notPassing.length)
        return [];
    const described = notPassing.map(describeCheck).join(', ');
    return [`guard checks not all pass: ${described}`];
}

