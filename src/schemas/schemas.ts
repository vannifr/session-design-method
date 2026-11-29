import type { Data } from '../core/types'
import { ASSUMPTION_ABOUT, ASSUMPTION_WAYS } from '../gates/assumptions'
import { LEARNING_MECHANISM_ENUM, MINING_PERSONA_ITEMS, MINING_TARGET_KINDS } from '../core/constants'

export const ASSUMPTIONS_SCHEMA: Data = {
    type: 'object',
    properties: {
        assumptions: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    id: { type: 'string' },
                    about: { type: 'string', enum: ASSUMPTION_ABOUT },
                    statement: { type: 'string' },
                    testQuestion: { type: 'string' },
                    testWay: { type: 'string', enum: ASSUMPTION_WAYS },
                },
                required: ['id', 'about', 'statement', 'testQuestion', 'testWay'],
            },
        },
    },
    required: ['assumptions'],
};

export const ARC_GUARD_JUDGED_SCHEMA: Data = {
    type: 'object',
    properties: {
        results: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    id: { type: 'string' },
                    status: { type: 'string', enum: ['pass', 'fail', 'open'] },
                    evidence: { type: 'string' },
                    line: { type: 'string' },
                    fix: { type: 'string' },
                },
                required: ['id', 'status', 'evidence'],
            },
        },
    },
    required: ['results'],
};

export const FORENSICS_SCHEMA: Data = {
    type: 'object',
    properties: {
        topicClusterCounts: { type: 'string' },
        depthLevelObserved: { type: 'string' },
        languageSplitByFormat: { type: 'string' },
        formatTracksAndSlotLengths: { type: 'string' },
        slotsPerFormat: { type: 'string' },
        titleRegister: { type: 'string' },
        recurringWinningGenres: { type: 'string' },
        counterCurrents: { type: 'string' },
        lastEditionTheme: { type: 'string' },
        namedLikelyCompetitors: { type: 'array', items: { type: 'string' } },
        droppableIdea: { type: 'string' },
    },
    required: ['namedLikelyCompetitors'],
};

export const CFP_MINING_SCHEMA: Data = {
    type: 'object',
    properties: {
        formatsAndDurations: { type: 'string' },
        languageOptions: { type: 'string' },
        physicalRequirements: { type: 'string' },
        speakerBenefits: { type: 'array', items: { type: 'string' } },
        absentBenefits: { type: 'array', items: { type: 'string' } },
        compensation: { type: 'string' },
        freezePoints: { type: 'string' },
        submissionFormFields: { type: 'array', items: { type: 'string' } },
        implicitSelectionCriteria: { type: 'array', items: { type: 'string' } },
        submissionsPerSpeakerPolicy: { type: 'string' },
        whoseEventItIs: { type: 'string' },
        inferredFactsUsedInAnyArgument: { type: 'array', items: { type: 'string' } },
        gradedFacts: {
            type: 'array',
            items: {
                type: 'object',
                properties: { fact: { type: 'string' }, grade: { type: 'string', enum: ['stated', 'observed', 'inferred'] } },
                required: ['fact', 'grade'],
            },
        },
    },
    required: ['speakerBenefits', 'absentBenefits', 'inferredFactsUsedInAnyArgument', 'gradedFacts'],
};

export const FACT_GATE_SCHEMA: Data = {
    type: 'object',
    properties: {
        verdicts: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    fact: { type: 'string' },
                    verdict: { type: 'string', enum: ['confirmed', 'dropped'] },
                    reason: { type: 'string' },
                },
                required: ['fact', 'verdict', 'reason'],
            },
        },
    },
    required: ['verdicts'],
};

export const WHY_NOW_SCHEMA: Data = {
    type: 'object',
    properties: {
        couldNotHaveBeenGivenTwoYearsAgo: { type: 'boolean' },
        couldNotHaveBeenGivenTwoYearsAgoReason: { type: 'string' },
        willBeCommonKnowledgeInThreeYears: { type: 'boolean' },
        willBeCommonKnowledgeInThreeYearsReason: { type: 'string' },
        passesBothHalves: { type: 'boolean' },
        namedCompetitors: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 3 },
        differentiationStatement: { type: 'string' },
        differentiationIsJustDeliveryStyle: { type: 'boolean' },
        formatChoiceJustified: { type: 'boolean' },
        formatChoiceReasoning: { type: 'string' },
        alternativeFormatWorthConsidering: { type: ['string', 'null'] },
    },
    required: ['passesBothHalves', 'namedCompetitors', 'differentiationStatement', 'differentiationIsJustDeliveryStyle', 'formatChoiceJustified', 'formatChoiceReasoning'],
};

export const P3_GATE_SCHEMA: Data = {
    type: 'object',
    properties: {
        passesGate: { type: 'boolean' },
        reason: { type: 'string' },
    },
    required: ['passesGate', 'reason'],
};

export const PERSONAS_SCHEMA: Data = {
    type: 'object',
    properties: {
        personas: {
            type: 'array',
            minItems: 3,
            maxItems: 5,
            items: {
                type: 'object',
                properties: {
                    name: { type: 'string' },
                    entryState: { type: 'string' },
                    privateWorry: { type: 'string' },
                    goodSessionFeelsLike: { type: 'string' },
                    mondayStoryToColleague: { type: 'string' },
                    exitCognitive: { type: 'string' },
                    exitCapability: { type: 'string' },
                    exitArtifact: { type: 'string' },
                    exitSocial: { type: 'string' },
                    exitIdentity: { type: 'string' },
                    exitExperience: { type: 'string' },
                    canNowSentence: { type: 'string' },
                },
                required: ['name', 'entryState', 'privateWorry', 'canNowSentence'],
            },
        },
        emotionalArc: { type: 'string' },
        discomfortPresent: { type: 'boolean' },
        closeDoesNotLandOnDiscomfort: { type: 'boolean' },
        nonGoals: { type: 'array', items: { type: 'string' } },
    },
    required: ['personas', 'emotionalArc', 'nonGoals'],
};

export const CLAIM_SCHEMA: Data = { type: 'object', properties: { claim: { type: 'string' } }, required: ['claim'] };

export const CLAIM_GATE_SCHEMA: Data = {
    type: 'object',
    properties: {
        isOneClauseNoAnd: { type: 'boolean' },
        isGenuinelyArguable: { type: 'boolean' },
        passesGate: { type: 'boolean' },
        reason: { type: 'string' },
    },
    required: ['isOneClauseNoAnd', 'isGenuinelyArguable', 'passesGate', 'reason'],
};

export function buildLoadBearingSchema(delivery: Data) {
    return {
        type: 'object',
        properties: {
            loadBearingBlock: { type: 'string' },
            sitsInSpeakersStrongestArea: { type: 'boolean' },
            sitsInSpeakersStrongestAreaReason: { type: 'string' },
            claimInstrumentMatch: { type: 'boolean' },
            learningLogicNamed: { type: 'string' },
            learningLogicLabelAccurate: { type: 'boolean' },
            formatPayloadMatch: { type: 'boolean' },
            traceabilityAllElementsServeClaim: { type: 'boolean' },
            learningMechanismsPresent: { type: 'array', items: { type: 'string', enum: LEARNING_MECHANISM_ENUM } },
            commitmentMechanismPresent: { type: 'boolean' },
            recommendation: { type: 'string' },
            ...(delivery ? {
                blocks: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            purpose: { type: 'string' },
                            durationMinutes: { type: 'number' },
                            learningMechanisms: { type: 'array', items: { type: 'string', enum: LEARNING_MECHANISM_ENUM } },
                            tracesToClaimHow: { type: 'string' },
                        },
                        required: ['purpose', 'durationMinutes', 'learningMechanisms', 'tracesToClaimHow'],
                    },
                },
                diagnosticExercise: {
                    type: ['object', 'null'],
                    properties: {
                        gradedDifficultyVariants: { type: 'array', items: { type: 'string' } },
                        decoys: { type: 'array', items: { type: 'string' } },
                        noHumiliationFraming: { type: 'string' },
                        targetHitRate: { type: 'string' },
                    },
                },
                exerciseArtifact: {
                    type: 'object',
                    properties: {
                        content: { type: 'string' },
                        changes: { type: 'array', items: { type: 'object', properties: { summary: { type: 'string' }, reason: { type: 'string' } }, required: ['summary', 'reason'] } },
                    },
                    required: ['content', 'changes'],
                },
            } : {}),
        },
        required: ['loadBearingBlock', 'sitsInSpeakersStrongestArea', 'claimInstrumentMatch', 'formatPayloadMatch', ...(delivery ? ['blocks', 'exerciseArtifact'] : [])],
    };
}

function buildSliceBlockSchema(depthIndex: Data) {
    const properties: Data = {
        id: { type: 'string' },
        name: { type: 'string' },
        line: { type: 'string' },
        interaction: { type: 'string' },
        durationRange: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 },
        beat: { type: 'string', enum: ['is', 'can'] },
        feeling: { type: 'string', pattern: String.raw `^\S+(\s+\S+){0,3}$` },
        delivery: { type: 'string', enum: ['story', 'facilitation', 'demo', 'interaction'] },
        interactionKind: { type: 'string', enum: ['real', 'predict', 'think'] },
    };
    const required: Data = ['id', 'name', 'line', 'interaction', 'durationRange'];
    if (depthIndex >= 1) {
        Object.assign(properties, {
            keyLines: { type: 'array', items: { type: 'string' }, maxItems: 3 },
            sourceLine: { type: 'string' },
            slideText: { type: 'string' },
            isDemoBlock: { type: 'boolean' },
            demoCheck: {
                type: ['object', 'null'],
                properties: { command: { type: 'string' }, expectedResult: { type: 'string' }, fallback: { type: 'string' } },
            },
        });
        required.push('keyLines', 'sourceLine', 'slideText');
    }
    if (depthIndex >= 2) {
        Object.assign(properties, {
            isExerciseBlock: { type: 'boolean' },
            slideTexts: { type: 'array', items: { type: 'string' } },
            verbatimOpening: { type: ['string', 'null'] },
            verbatimClosing: { type: ['string', 'null'] },
            demoFallback: { type: ['string', 'null'] },
            exerciseMaterial: { type: ['string', 'null'] },
        });
    }
    return { type: 'object', properties, required };
}

export function buildSliceIncrementSchema(depthIndex: Data) {
    return {
        type: 'object',
        properties: {
            blocks: { type: 'array', items: buildSliceBlockSchema(depthIndex) },
            slideTitles: { type: 'array', items: { type: 'string' }, maxItems: 20 },
            checkpoints: { type: 'array', items: { type: 'string' }, maxItems: 4 },
        },
        required: ['blocks', 'slideTitles', 'checkpoints'],
    };
}

export const SLICE_PREMORTEM_TOP3_SCHEMA: Data = {
    type: 'object',
    properties: { top3: { type: 'array', items: { type: 'string' }, maxItems: 3 } },
    required: ['top3'],
};

export const SLICE_PERSONA_CHECK_SCHEMA: Data = {
    type: 'object',
    properties: {
        persona: { type: 'string' },
        isNonTechnical: { type: 'boolean' },
        findings: { type: 'array', items: { type: 'string' } },
    },
    required: ['persona', 'isNonTechnical', 'findings'],
};

export const SLICE_EXERCISE_STRESS_TEST_SCHEMA: Data = {
    type: 'object',
    properties: {
        issuesFound: { type: 'array', items: { type: 'string' } },
        passesGate: { type: 'boolean' },
    },
    required: ['issuesFound', 'passesGate'],
};

export const SLICE_DECK_CRAFT_CHECK_SCHEMA: Data = {
    type: 'object',
    properties: {
        passesGate: { type: 'boolean' },
        issues: { type: 'array', items: { type: 'string' } },
    },
    required: ['passesGate'],
};

export const SLICE_PERSONA_REVIEW_SCHEMA: Data = {
    type: 'object',
    properties: {
        finding: { type: 'string' },
        routesToPhase: { type: 'string' },
    },
    required: ['finding'],
};

export function buildP7HalfSchema(delivery: Data) {
    return {
        type: 'object',
        properties: {
            issuesFound: {
                type: 'array',
                items: {
                    type: 'object',
                    properties: {
                        instructionExcerpt: { type: 'string' },
                        issueType: { type: 'string' },
                        fix: { type: 'string' },
                    },
                    required: ['instructionExcerpt', 'issueType', 'fix'],
                },
            },
            timingImpactMinutes: { type: 'number' },
            passesGate: { type: 'boolean' },
            ...(delivery ? {
                measurementClaimMismatch: {
                    type: 'object',
                    properties: {
                        found: { type: 'boolean' },
                        note: { type: ['string', 'null'] },
                        unmeasurableInThisFormat: { type: 'boolean' },
                    },
                    required: ['found'],
                },
            } : {}),
        },
        required: ['issuesFound', 'passesGate', ...(delivery ? ['measurementClaimMismatch'] : [])],
    };
}

export const P8_SCHEMA: Data = {
    type: 'object',
    properties: {
        totalsUnderSlot: { type: 'boolean' },
        namedBufferPresent: { type: 'boolean' },
        compressionOrderWritten: { type: 'boolean' },
        scalingCheckedLowHigh: { type: 'boolean' },
        languageDesignAddressed: { type: 'boolean' },
        hybridHandlingAddressed: { type: 'boolean' },
        materialsListComplete: { type: 'boolean' },
        noUnavoidableDependency: { type: 'boolean' },
        issues: { type: 'array', items: { type: 'string' } },
        passesGate: { type: 'boolean' },
    },
    required: ['totalsUnderSlot', 'passesGate'],
};

export const DECK_SCHEMA: Data = {
    type: 'object',
    properties: {
        slideCount: { type: 'number' },
        highDensitySlides: { type: 'array', items: { type: 'string' } },
        claimVisuallyAnchored: { type: 'boolean' },
        claimAnchorLocation: { type: ['string', 'null'] },
        accessibilityFlags: { type: 'array', items: { type: 'string' } },
        demoFallbackRepresented: { type: ['boolean', 'null'] },
        issues: { type: 'array', items: { type: 'string' } },
        passesGate: { type: 'boolean' },
    },
    required: ['slideCount', 'claimVisuallyAnchored', 'passesGate'],
};

export const DRY_RUN_PLAN_SCHEMA: Data = {
    type: 'object',
    properties: {
        rungs: {
            type: 'array',
            minItems: 4,
            maxItems: 4,
            items: {
                type: 'object',
                properties: {
                    rung: { type: 'number', enum: [1, 2, 3, 4] },
                    whatToTest: { type: 'string' },
                    suggestedTiming: { type: 'string' },
                },
                required: ['rung', 'whatToTest', 'suggestedTiming'],
            },
        },
        instrumentation: {
            type: 'object',
            properties: {
                clarifyingQuestionsPerExerciseTarget: { type: 'string' },
                artifactsCompletedTracking: { type: 'string' },
                hitRateVsP7Target: { type: 'string' },
                oneQuestionExitPrompt: { type: 'string' },
                followUpOptIn: { type: 'string' },
            },
            required: ['clarifyingQuestionsPerExerciseTarget', 'artifactsCompletedTracking', 'hitRateVsP7Target', 'oneQuestionExitPrompt', 'followUpOptIn'],
        },
    },
    required: ['rungs', 'instrumentation'],
};

export const ARTIFACT_GENERATION_SCHEMA: Data = {
    type: 'object',
    properties: {
        content: { type: 'string' },
        changes: {
            type: 'array',
            items: { type: 'object', properties: { summary: { type: 'string' }, reason: { type: 'string' } }, required: ['summary', 'reason'] },
        },
    },
    required: ['content', 'changes'],
};

export const CHECKLIST_SCHEMA: Data = {
    type: 'object',
    properties: {
        items: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    section: { type: 'string', enum: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'] },
                    item: { type: 'string' },
                    status: { type: 'string', enum: ['satisfied', 'waived', 'open'] },
                    evidence: { type: ['string', 'null'] },
                    waivedReason: { type: ['string', 'null'] },
                },
                required: ['section', 'item', 'status'],
            },
        },
    },
    required: ['items'],
};

export const RETRO_SCHEMA: Data = {
    type: 'object',
    properties: {
        premortemPredictionsChecked: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    originalMode: { type: 'string' },
                    actuallyOccurred: { type: 'boolean' },
                    note: { type: 'string' },
                },
                required: ['originalMode', 'actuallyOccurred', 'note'],
            },
        },
        claimHeldUnderRealAudience: { type: 'string' },
        whatSurprised: { type: 'string' },
        suggestedEvidenceDraft: { type: 'string' },
        evidenceDraftIsDraftOnly: { type: 'boolean', enum: [true] },
    },
    required: ['premortemPredictionsChecked', 'claimHeldUnderRealAudience', 'whatSurprised', 'suggestedEvidenceDraft', 'evidenceDraftIsDraftOnly'],
};

export const TITLE_ABSTRACT_SCHEMA: Data = {
    type: 'object',
    properties: {
        tenCandidates: { type: 'array', items: { type: 'string' }, minItems: 10, maxItems: 10 },
        finalTitle: { type: 'string' },
        abstract: { type: 'string' },
        honestAboutWhatWasBuilt: { type: 'boolean' },
        mappedOntoCfpQuestions: { type: 'string' },
    },
    required: ['tenCandidates', 'finalTitle', 'abstract'],
};

export const TITLE_AUDIT_SCHEMA: Data = {
    type: 'object',
    properties: {
        tenSecondClarityTest: { type: 'boolean' },
        honestAboutWhatWasBuilt: { type: 'boolean' },
        freezeDisciplineOk: { type: 'boolean' },
        mappedOntoCfpQuestions: { type: 'string' },
        passesGate: { type: 'boolean' },
        recommendation: { type: 'string' },
        alternativeCandidatesIfFailing: { type: 'array', items: { type: 'string' }, maxItems: 5 },
        unsupportedClaims: { type: 'array', items: { type: 'string' } },
    },
    required: ['tenSecondClarityTest', 'passesGate', 'recommendation'],
};

export const PERSONA_REVIEW_SCHEMA: Data = {
    type: 'object',
    properties: {
        findings: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    finding: { type: 'string' },
                    source: { type: 'string' },
                    severity: { type: 'string', enum: ['low', 'medium', 'high'] },
                    action: { type: 'string' },
                    routesToPhase: { type: 'string', enum: ['P1', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P8¾', 'P9', 'P11', 'none'] },
                },
                required: ['finding', 'severity', 'routesToPhase'],
            },
        },
        acceptRejectPrediction: { type: 'string', enum: ['accept', 'reject', 'borderline'] },
        predictionReason: { type: 'string' },
    },
    required: ['findings', 'acceptRejectPrediction'],
};

export const MINING_CANDIDATE_SCHEMA: Data = {
    type: 'object',
    properties: {
        candidates: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    title: { type: 'string' },
                    citation: { type: 'string' },
                    url: { type: 'string' },
                    qualityLabel: { type: 'string' },
                    passage: { type: 'string' },
                    shows: { type: 'string' },
                    doesNotShow: { type: 'string' },
                    relevance: { type: 'string' },
                },
                required: ['title', 'citation', 'url', 'qualityLabel', 'passage', 'shows', 'doesNotShow', 'relevance'],
            },
        },
    },
    required: ['candidates'],
};

export const MINING_DOWNLOAD_SCHEMA: Data = {
    type: 'object',
    properties: { file: { type: 'string' }, textFile: { type: 'string' } },
    required: ['file', 'textFile'],
};

const MINING_ITEM_SCHEMA: Data = {
    type: 'object',
    properties: {
        insight: { type: 'string' },
        sentence: { type: 'string' },
        targetMoment: {
            type: 'object',
            properties: { kind: { type: 'string', enum: MINING_TARGET_KINDS }, ref: { type: 'string' } },
            required: ['kind', 'ref'],
        },
        quotes: {
            type: 'array',
            minItems: 1,
            items: {
                type: 'object',
                properties: { text: { type: 'string' }, file: { type: 'string' }, speaker: { type: 'string' } },
                required: ['text', 'file', 'speaker'],
            },
        },
        sourceQualityLabel: { type: 'string' },
        claim: { type: 'string' },
        persona: { type: 'string' },
        question: { type: 'string' },
        patternSources: { type: 'array', items: { type: 'string' } },
    },
    required: ['insight', 'sentence', 'targetMoment', 'quotes', 'sourceQualityLabel'],
};

export const MINING_LENS_SCHEMA: Data = {
    type: 'object',
    properties: {
        items: { type: 'array', maxItems: MINING_PERSONA_ITEMS, items: MINING_ITEM_SCHEMA },
        gaps: { type: 'array', items: { type: 'string' } },
    },
    required: ['items', 'gaps'],
};

export const MINING_PRESENCE_SCHEMA: Data = {
    type: 'object',
    properties: {
        results: {
            type: 'array',
            items: { type: 'object', properties: { present: { type: 'boolean' }, note: { type: 'string' } }, required: ['present'] },
        },
    },
    required: ['results'],
};

export const MINING_REFUTE_SCHEMA: Data = {
    type: 'object',
    properties: {
        attributedToRightPerson: { type: 'boolean' },
        contextSupportsInsight: { type: 'boolean' },
        qualityLabelCorrect: { type: 'boolean' },
        reason: { type: 'string' },
    },
    required: ['attributedToRightPerson', 'contextSupportsInsight', 'qualityLabelCorrect', 'reason'],
};

