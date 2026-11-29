'use strict'

module.exports = {
  SPEC_LIMITS: { agentCallCap: 0, sliceCaps: {} },
  execute: async () => ({}),
  fill: (schema, value) => value,
  classify: () => ['P7', 'generate'],
  validateSpecArgs: () => {},
  planRun: () => ({ mode: null, unknownMode: false, isSlice: false, highway: false, delivery: false, depth: 'dirt', builtInCap: 60, planned: [], warnings: [], frozen: [], language: 'en', idPattern: '^EV-[0-9]+$' }),
  callLimit: () => Infinity,
  capAbortReason: () => null,
  reserveCalls: (args) => args.maxAgents,
  simulatedCallCount: () => 0,
  simulationExhaustsCap: () => false,
  settleAbortReason: (reason) => reason,
  frozenDraft: (args) => args.existingDraft || {},
  buildSpecResult: () => ({}),
}
