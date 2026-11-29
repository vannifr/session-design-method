import { AGENT_CALL_CAP, SLICE_CALL_CAPS, SLICE_DEPTH_ORDER } from '../core/constants';
import type { Data } from '../core/types';

export const ALL_PHASES = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P8q', 'P9', 'P10'];
export const SPEC_LIMITS = { agentCallCap: AGENT_CALL_CAP, sliceCaps: SLICE_CALL_CAPS };

function fail(field: string, cause: string, action: string): Error {
  return new Error(`${field} ${cause}; ${action}`);
}

export function validateSpecArgs(args: Data): void {
  if (args.maxAgents !== undefined && !(Number.isInteger(args.maxAgents) && args.maxAgents > 0)) {
    throw fail('args.maxAgents', `must be a positive integer, got ${JSON.stringify(args.maxAgents)}`, 'supply a whole number of 1 or more');
  }
  if (args.evidenceMining && args.mode !== 'slice') {
    throw fail('args.evidenceMining', "is only allowed in mode 'slice'", "set args.mode to 'slice' or remove args.evidenceMining");
  }
}

export function planRun(args: Data, config: Data): Data {
  const warnings: Data[] = [];
  const unknownMode = !!args.mode && !['submission', 'delivery', 'slice'].includes(args.mode);
  const mode = unknownMode ? null : args.mode || null;
  const isSlice = mode === 'slice';
  let depth = args.depth || 'dirt';
  if (isSlice && !SLICE_DEPTH_ORDER.includes(depth)) {
    warnings.push({ code: 'DEPTH_UNKNOWN', message: `unknown depth '${depth}'; using 'dirt'` });
    depth = 'dirt';
  }
  const highway = isSlice && depth === 'highway';
  const delivery = mode === 'delivery' || highway;
  const builtInCap = isSlice && !highway ? SLICE_CALL_CAPS[depth] : AGENT_CALL_CAP;
  if (args.postDeliveryReport === undefined && !args.speakerInventory) warnings.push({ code: 'P0_MISSING', message: 'no speakerInventory; P0 is a human answer, treat P0-dependent gates as unresolved' });
  if (unknownMode) warnings.push({ code: 'MODE_UNKNOWN', message: `unknown mode '${args.mode}'; default behaviour applies` });
  if (args.postDeliveryReport && args.priorRun !== undefined && args.priorRun !== null) {
    const pr = args.priorRun;
    const bad = typeof pr !== 'object' || Array.isArray(pr) || (pr.claim !== undefined && pr.claim !== null && typeof pr.claim !== 'string');
    if (bad) warnings.push({ code: 'PRIORRUN_MALFORMED', message: 'args.priorRun ignored; expected { claim, premortem, loadBearing }' });
  }
  let planned: string[];
  if (args.postDeliveryReport) planned = [];
  else if (isSlice && !highway) planned = ['P4', 'P6', 'P7', ...(args.guard === false ? [] : ['P10'])];
  else if (mode === 'submission') planned = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P9', 'P10'];
  else planned = ALL_PHASES.slice();
  return {
    mode,
    unknownMode,
    isSlice,
    highway,
    delivery,
    depth,
    builtInCap,
    planned,
    warnings,
    frozen: args.frozenArtifacts || [],
    language: args.language || (config && config.language) || 'en',
    idPattern: (config && config.evidence && config.evidence.idPattern) || '^EV-[0-9]+$',
  };
}

export function callLimit(args: Data, builtInCap: number): number {
  return Math.min(args.maxAgents === undefined ? Infinity : args.maxAgents, builtInCap);
}

export function capAbortReason(calls: number, args: Data, builtInCap: number): string | null {
  if (calls + 1 <= callLimit(args, builtInCap)) return null;
  const limit = args.maxAgents === undefined ? Infinity : args.maxAgents;
  return limit < builtInCap ? 'MAX_AGENTS_EXCEEDED' : 'AGENT_CALL_CAP_EXCEEDED';
}

export function reserveCalls(args: Data, builtInCap: number, used: number): number | undefined {
  if (used <= 0) return args.maxAgents;
  const value = Math.min(args.maxAgents === undefined ? Infinity : args.maxAgents, builtInCap - used);
  return value === Infinity ? undefined : value;
}

export function simulatedCallCount(sim: number, builtInCap: number): number {
  return Math.min(sim || 0, builtInCap);
}

export function simulationExhaustsCap(sim: number, builtInCap: number): boolean {
  return sim > 0 && sim >= builtInCap;
}

export function settleAbortReason(reason: string | null, args: Data, sim: number, builtInCap: number): string | null {
  if (reason === 'MAX_AGENTS_EXCEEDED' && sim > 0 && (args.maxAgents === undefined || args.maxAgents >= builtInCap - sim)) return 'AGENT_CALL_CAP_EXCEEDED';
  return reason;
}

export function frozenDraft(args: Data, frozen: Data, preClaim: string | null): Data {
  const base: Data = { ...(args.existingDraft || {}) };
  if (preClaim) base.claim = preClaim;
  const draft: Data = { ...base };
  if (frozen.includes('claim') && !draft.claim) draft.claim = '[frozen: no claim supplied]';
  if ((frozen.includes('title') || frozen.includes('abstract')) && !(draft.title && draft.abstract)) {
    draft.title = draft.title || '[frozen: no title supplied]';
    draft.abstract = draft.abstract || '[frozen: no abstract supplied]';
  }
  return draft;
}
