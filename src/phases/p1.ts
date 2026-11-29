import type { Ctx } from '../core/ctx';
import type { Data } from '../core/types';
import { FORENSICS_SCHEMA } from '../schemas/schemas';

export async function runP1(cx: Ctx): Promise<Data> {
  const { log, safeAgent } = cx;
  const { conferenceName, priorProgrammeText } = cx.input;
  if (!priorProgrammeText) {
      log('P1 skipped — no priorProgrammeText supplied.');
      return null;
  }
  return safeAgent(`You are doing conference forensics (P1 of a session-design method) for "${conferenceName}".\n\nPrevious edition's session list / programme text:\n\n${priorProgrammeText}\n\nCount and extract, don't summarize: topic-cluster counts, the depth level actually programmed, the language split PER FORMAT, format tracks and slot lengths, slots per format, the title register, recurring winning genres, any counter-current session that won a slot, last edition's theme, and named likely competing sessions/speakers for a similar topic. Name at least one candidate idea this data suggests dropping, if evident.`, { schema: FORENSICS_SCHEMA, phase: 'Positioning', label: 'P1 conference forensics' });
}
