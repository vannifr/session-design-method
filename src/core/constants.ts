import type { Data } from './types'

export const PHASE_ORDER: Data = ['P1', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P8¾', 'P9'];

export const MAX_REVISION_ROUNDS = 1;

export const AGENT_CALL_CAP = 60;

export const CIRCUIT_WINDOW = 5;

export const CIRCUIT_TRIP_THRESHOLD = 3;

export const REVISION_BUDGET_THRESHOLD = 0.8;

export const SLICE_DEPTH_ORDER: Data = ['dirt', 'cobblestone', 'asphalt', 'highway'];

export const SLICE_CALL_CAPS: Data = { dirt: 6, cobblestone: 12, asphalt: 22 };

export const SLICE_HUMAN_GATE_KIND: Data = {
    dirt: 'rough dry-run',
    cobblestone: 'stopwatch dry-run per block',
    asphalt: 'dry-run with 3-4 people',
    highway: 'live',
};

export const SLICE_REVIEW_PERSONAS: Data = ['Skeptical practitioner', 'Enthusiastic newcomer', 'Time-pressed manager', 'Programme committee'];

export const MINING_PURPOSES: Data = ['verify', 'discover'];

export const MINING_MAX_GAPS = 3;

export const MINING_MAX_ITEMS = 5;

export const MINING_TARGET_KINDS: Data = ['existing-block', 'new-block', 'hand-raise-or-poll', 'challenge'];

export const MINING_DEFAULT_LIBRARY_ROOT = './library';

export const MINING_EXTRA_LENSES: Set<Data> = new Set(['steelman']);

export const MINING_PERSONA_ITEMS = 10;

export const MINING_MIN_PATTERN_SOURCES = 3;

export const LEARNING_MECHANISM_ENUM: Data = [
    'prediction-before-reveal',
    'concrete-before-abstract',
    'written-generation-before-verbal',
    'one-retrieval-moment',
    'one-artifact-in-own-handwriting',
    'commitment-with-date-and-named-person',
    'counter-evidence-delivered-by-speaker',
    'hard-number-cap',
];

export const QUALITY_CHECKLIST_TEXT = `## A. Positioning
- Theme fit demonstrable without quoting the theme back
- Differentiated against three named likely competing submissions
- Register matches the conference's observed title and framing style
- Depth calibrated to the depth actually programmed, not to the speaker's preference
- Why-now passes both halves of the test
- Not re-litigating a conversation this community already closed
- Contributes to programme balance rather than duplicating an existing slot
- Format chosen for competition density as well as fit

## B. Speaker fit
- Load-bearing block sits in the speaker's strongest area
- At least one first-hand observation from the speaker's own practice
- Every foreseeable hostile question answerable from the speaker's own expertise
- Delivery repertoire matches what the speaker reaches for habitually
- IP hygiene: own framing throughout, no reuse of others' material
- Opportunity cost proportionate to the speaker's business situation
- Language of delivery matches the speaker's production, not just comprehension

## C. Intent
- Single claim: one clause, no "and", genuinely arguable
- Exit state defined across all six dimensions
- Identity dimension addressed with agency, not only insight
- Non-goals written down
- Personas grounded in programme evidence, each with a private worry
- Emotional arc named; discomfort present; close never lands on it

## D. Coherence
- What you measure sits at the level the claim asserts
- Learning logic named and the label accurate
- Format matches the payload
- Every element traces to the claim
- No inferred conference fact carries a strategic argument

## E. Learning
- Prediction before reveal
- Concrete before abstract
- Written generation before verbal exchange
- One retrieval moment
- One artifact in their handwriting about their own situation
- Commitment with a date and a named person
- Difficulty graded, with variants and a stated target hit rate
- Decoys present so blanket strategies cannot win
- No humiliation path; hardness declared up front
- Honest about what is diagnosed versus what is taught
- Follow-up instrumentation in place
- Number cap enforced

## F. Delivery
- Minute plan totals less than the slot
- Instruction time budgeted at 2-3x estimate
- Closing block immovable, compression order pre-written
- Named buffer
- Slot variants for shortest and longest plausible slot
- Scaling verified at low and high plausible headcount
- Movement layer present where the format allows, and outside any measurement
- Language design: production/comprehension gap respected, small-group language free, artifact language decided against who must read it
- Hybrid interactions mirrored or consciously excluded
- No internet, tool or demo dependency unless unavoidable
- Complete materials list with spares

## G. Evidence
- Every load-bearing factual claim verified at source
- Provenance tagged: stated / observed / inferred
- Counter-evidence delivered by the speaker before Q&A
- Limitations of the strongest study stated out loud

## H. Submission
- Title written after the design, not before
- Title leaves build freedom past the freeze point
- Abstract honest about what was actually built
- Multi-submission set non-redundant, each standing alone, personas allocated
- Withdrawal ranking decided in advance
- Every form field answered deliberately
- Abstract mapped onto the CfP's own questions

## I. Validation
- Instruction stress test done before the minute plan
- Persona review across committee and all primary personas
- Accept/reject prediction made per submission
- Rung 3 executed on the riskiest exercise with difficulty variants
- Clarifying-question count measured and under two per exercise
- Simulated timings multiplied by ~1.5`;

export const NO_DRAFT_CHANGES: Data = [{ summary: 'generated from scratch', reason: 'no draft was supplied' }];

export const MINING_NO_WRITE_INSTRUCTION = 'Return your output as structured data only — you must NOT create or edit any file, and do NOT touch the deck, the evidence register or any outline; the speaker decides what happens with your findings.';

export const MINING_STEELMAN_INSTRUCTION = 'Steelman the OPPOSITE of each core claim of the talk, one item per claim: the strongest honest case against it that the library supports, plus the sentence the speaker could say to pre-empt it. Set claim to the claim you counter. targetMoment.ref is the slide or block it would replace or strengthen.';

export const MINING_PERSONAS_INSTRUCTION = 'Simulate FIVE sceptical audience personas that fit the audience context, and give each persona its TWO hardest questions. Answer every question from the library only: one item per answered question (insight = the question, sentence = the answer the speaker could give, plus persona and question). Where the library has no answer, do NOT invent one: list it under gaps as "[persona] question - no answer in the library". This is preparation for the human dry-run, never a substitute for it. targetMoment.ref is the slide or block where the question would come up.';

export const MINING_PATTERNS_INSTRUCTION = 'Find patterns that appear in at least THREE independent sources of the library (different authors or organisations, different files) and that the talk does not use yet. One item per pattern: patternSources lists the library files of the sources, quotes carries at least one verbatim quote per source. targetMoment.ref is the slide or block it would replace or strengthen.';

export const NO_FILE_WRITE_RULE = 'Return your output as structured data only — you must NOT create or edit any file; the caller writes every artefact from what you return.';

export const AUTONOMOUS_ELIGIBLE_DEPTHS: Set<Data> = new Set(['dirt', 'cobblestone']);

export const YOU_KINDS: Set<Data> = new Set(['scene', 'figure', 'quote', 'submit', 'money', 'positioning', 'client-contact', 'recording']);

export const EVIDENCE_MARKER_PATTERN = /\[EVIDENCE\s+NEEDED[^\]]*\]?/gi;

export const ENGAGEMENT_VALUES: Set<Data> = new Set(['booking', 'cfp', 'none']);

