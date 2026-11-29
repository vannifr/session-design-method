import type { Ctx } from '../core/ctx';
import type { Data } from '../core/types';
import { RETRO_SCHEMA } from '../schemas/schemas';

export function retroObservedLines(report: Data) {
  const lines: Data = [];
  const aud = report && report.observedAudience;
  if (aud && typeof aud === 'object' && !Array.isArray(aud)) {
    const parts = Object.entries(aud).filter(([, n]) => Number.isFinite(n)).map(([role, n]) => `${role}: ${n}`);
    if (parts.length) lines.push(`- Observed audience (role: count): ${parts.join(', ')}`);
  }
  if (Array.isArray(report?.qaAsked) && report.qaAsked.length) lines.push(`- Questions asked: ${report.qaAsked.filter((q: Data) => typeof q === 'string').join(' | ')}`);
  else if (Number.isFinite(report?.qaAsked)) lines.push(`- Questions asked: ${report.qaAsked}`);
  if (Number.isFinite(report?.minutesActual)) lines.push(`- Minutes actually used: ${report.minutesActual}`);
  if (typeof report?.versionRef === 'string' && report.versionRef.trim()) lines.push(`- Version given (deck folder or commit): ${report.versionRef.trim()}`);
  return lines;
}

export async function runRetro(cx: Ctx): Promise<void> {
  const { log, phase, safeAgent } = cx;
  const { conferenceName, format, postDeliveryReport, priorRun } = cx.input;
  const st = cx.state;
  phase('Post-delivery retro');
  log('Post-delivery retro mode: P1-P10 skipped (the talk already happened). Comparing the real account against pre-delivery predictions where available.');
  const retroPremortem: Data = priorRun ? priorRun.premortem : st.premortem;
  const retroClaim: Data = priorRun ? priorRun.claim : st.claim;
  const retroLoadBearing: Data = priorRun ? priorRun.loadBearing : st.loadBearing;
  if (priorRun) {
      log('Post-delivery retro: using priorRun (predictions supplied in args) to compare against.');
  }
  else {
      log('Post-delivery retro: no priorRun supplied — standalone, nothing to compare beyond whatever was computed in this same invocation (may be null).');
  }
  if (priorRun && !(typeof priorRun.versionRef === 'string' && priorRun.versionRef.trim())) {
      log('Post-delivery retro: priorRun has no versionRef, so the predictions cannot be tied to the version that was given; add the deck folder or commit.');
  }
  const observedLines: Data = retroObservedLines(postDeliveryReport);
  if (!observedLines.length) {
      log('Post-delivery retro: the report has no observedAudience, qaAsked, minutesActual or versionRef, so the audience, the questions, the real timing and the version given are not captured.');
  }
  async function runPostDeliveryRetro() {
      return safeAgent(`Post-delivery retrospective for a ${format} at "${conferenceName}".\n\nReal account from the speaker:\n- What happened: ${postDeliveryReport.whatHappened}\n- Audience reaction: ${postDeliveryReport.audienceReaction}\n- Did the claim hold? ${postDeliveryReport.claimHeld === null ? 'unclear' : postDeliveryReport.claimHeld}\n- What broke (if anything): ${postDeliveryReport.whatBroke || 'nothing reported'}${observedLines.length ? `\n${observedLines.join('\n')}` : ''}\n\nPre-delivery predictions (if available):\n- Pre-mortem (P5): ${retroPremortem ? JSON.stringify(retroPremortem) : '(not available — standalone retro, no pre-delivery prediction supplied)'}\n- Single claim (P6): ${retroClaim || '(not available)'}\n- Load-bearing (P7): ${retroLoadBearing ? JSON.stringify(retroLoadBearing) : '(not available)'}\n\nFor each pre-mortem failure mode that was predicted, state whether it actually occurred during the real delivery. If no pre-mortem is available, return an empty premortemPredictionsChecked array with a note explaining why. Assess whether the claim held under a real audience (true/false/"unclear"). Name what surprised you. Draft a one-paragraph evidence-register entry summarizing what was learned — this is a DRAFT ONLY, never treat it as registered evidence.\n\nIMPORTANT: set evidenceDraftIsDraftOnly to true. This is a signal field that must always be the literal boolean true.`, { schema: RETRO_SCHEMA, phase: 'Post-delivery retro', label: 'Post-delivery retro' });
  }
  st.postDeliveryRetro = await runPostDeliveryRetro();
  log('Post-delivery retro complete. suggestedEvidenceDraft is a DRAFT — register it yourself through your evidence process if you confirm it, per the evidence rule. Nothing was written to the evidence register automatically.');
  st.synthesis = await safeAgent(`Synthesize a post-delivery retrospective for a ${format} at "${conferenceName}".\n\nRetro result: ${JSON.stringify(st.postDeliveryRetro)}\n\nWrite a brief status report: what was predicted vs what actually happened, whether the claim held, what surprised, and the draft evidence entry. Remind the reader that the evidence draft is NOT registered — they must confirm and register it themselves.`, { phase: 'Synthesis', label: 'Final report' });
}
