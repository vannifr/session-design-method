import type { Data } from './types';

export type RunState = {
  forensics: Data;
  cfpMining: Data;
  whyNow: Data;
  personaContext: Data;
  premortem: Data;
  claim: Data;
  loadBearing: Data;
  instructionStressTest: Data;
  structureTiming: Data;
  deckCraft: Data;
  titleAbstract: Data;
  personaReviews: Data;
  revisionRound: Data;
  actionable: Data;
  dryRunPlan: Data;
  qualityChecklist: Data;
  artifacts: Data;
  synthesis: Data;
  abortedReason: Data;
  postDeliveryRetro: Data;
  sliceIncrement: Data;
  evidenceReport: Data;
  agentCallCount: Data;
  circuitOpen: Data;
  circuitLoggedOpen: Data;
  artifactState: Data;
  recentOutcomes: Data;
};

export function createState(): RunState {
  return {
    forensics: null,
    cfpMining: null,
    whyNow: null,
    personaContext: { personas: [], emotionalArc: null, discomfortPresent: null, closeDoesNotLandOnDiscomfort: null, nonGoals: [] },
    premortem: null,
    claim: null,
    loadBearing: null,
    instructionStressTest: null,
    structureTiming: null,
    deckCraft: null,
    titleAbstract: null,
    personaReviews: [],
    revisionRound: 0,
    actionable: [],
    dryRunPlan: null,
    qualityChecklist: null,
    artifacts: { exercises: null, minutePlan: null, deckOutline: null },
    synthesis: null,
    abortedReason: null,
    postDeliveryRetro: undefined,
    sliceIncrement: null,
    evidenceReport: null,
    agentCallCount: 0,
    circuitOpen: false,
    circuitLoggedOpen: false,
    artifactState: { exercises: null, minutePlan: null, deckOutline: null },
    recentOutcomes: [],
  };
}
