import type { Ctx } from '../core/ctx';
import type { Data } from '../core/types';
import { CFP_MINING_SCHEMA, FACT_GATE_SCHEMA } from '../schemas/schemas';

export async function runP2(cx: Ctx): Promise<Data> {
  const { log, safeAgent } = cx;
  const { cfpText, conferenceName } = cx.input;
  if (!cfpText) {
      log('P2 skipped — no cfpText supplied.');
      return null;
  }
  return safeAgent(`You are mining a CfP as a structured document (P2), not prose, for "${conferenceName}".\n\nCfP text:\n\n${cfpText}\n\nExtract in order: formats and exact durations (note if Q&A is inside the slot), language options, physical/streaming requirements, the COMPLETE list of stated speaker benefits (absence of a benefit means no benefit — never infer one from a channel or past edition existing), compensation, freeze points, every submission form field, implicit selection criteria, submissions-per-speaker policy if stated, and whose event this is. Separately list any fact you are only INFERRING (not stated, not counted from a programme) that a strategic argument might lean on. Additionally, grade EVERY individual fact you extracted above — not only the risky subset — as 'stated' (in the CfP or from an organiser), 'observed' (counted in a published programme), or 'inferred' (your own reasoning); fill gradedFacts with one entry per fact.`, { schema: CFP_MINING_SCHEMA, phase: 'Positioning', label: 'P2 CfP mining' });
}

export async function runP2FactGate(cx: Ctx, cfpMiningRaw: Data): Promise<void> {
  const { log, safeAgent } = cx;
  const { cfpText } = cx.input;
  const st = cx.state;
  if (cfpMiningRaw && cfpMiningRaw.inferredFactsUsedInAnyArgument.length) {
      const factGate = await safeAgent(`Adversarially check each of these facts, extracted from a CfP as candidates a strategic argument might lean on: ${JSON.stringify(cfpMiningRaw.inferredFactsUsedInAnyArgument)}\n\nFull CfP text for cross-checking:\n\n${cfpText}\n\nFor each: can it actually be confirmed as explicitly STATED or as OBSERVED (counted in a real programme/page), or is it genuinely just an inference that must be dropped? Default to "dropped" when in doubt — an inference that survives unverified is the most expensive kind of error this method warns about.`, { schema: FACT_GATE_SCHEMA, phase: 'Positioning', label: 'P2 fact gate' });
      if (!factGate) {
          log('P2 fact gate: agent call failed (likely rate limit) — dropping ALL inferred facts as a precaution rather than trusting them unverified.');
          st.cfpMining = { ...cfpMiningRaw, inferredFactsUsedInAnyArgument: [], factGateNotes: null, factGateFailed: true };
      }
      else {
          const dropped = factGate.verdicts.filter((v: Data) => v.verdict === 'dropped');
          if (dropped.length)
              log(`P2 fact gate: dropped ${dropped.length}/${factGate.verdicts.length} inferred fact(s) — ${dropped.map((d: Data) => d.fact).join('; ')}`);
          st.cfpMining = { ...cfpMiningRaw, inferredFactsUsedInAnyArgument: [], factGateNotes: factGate.verdicts };
      }
  }
}
