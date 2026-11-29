import { MINING_MAX_ITEMS, MINING_NO_WRITE_INSTRUCTION, MINING_PATTERNS_INSTRUCTION, MINING_PERSONAS_INSTRUCTION, MINING_PERSONA_ITEMS, MINING_STEELMAN_INSTRUCTION, MINING_TARGET_KINDS } from '../core/constants';
import type { Ctx } from '../core/ctx';
import type { Data } from '../core/types';
import { buildWebResearchNeeded } from '../gates/autonomous';
import { buildVerifySections, miningItemProblem } from '../routing/routing';
import { MINING_CANDIDATE_SCHEMA, MINING_DOWNLOAD_SCHEMA, MINING_LENS_SCHEMA, MINING_PRESENCE_SCHEMA, MINING_REFUTE_SCHEMA } from '../schemas/schemas';

function miningSpent(cx: Ctx) {
  const { budget } = cx;
    return budget?.total ? budget.spent() : null;
}

function miningTokens(cx: Ctx, spentBefore: Data) {
    const spentAfter = miningSpent(cx);
    return spentBefore !== null && spentAfter !== null ? { spentBefore, spentAfter, used: spentAfter - spentBefore } : null;
}

async function runMiningProposal(cx: Ctx) {
  const { log, runParallelSafe, safeAgent } = cx;
  const { EVIDENCE_RULES, audienceContextText, conferenceName, format, miningGaps, miningPurpose, sliceEffectiveDepth, sourceStatusText } = cx.input;
    const spentBefore = miningSpent(cx);
    const proposals = await runParallelSafe(miningGaps.map((gap: Data, i: Data) => () => safeAgent(`Evidence mining phase 0, step 1 (propose only) — source candidates for a ${format} at "${conferenceName}". Named gap: ${gap}\n\nAudience context: ${audienceContextText}\nAlready verified (do not repeat): ${sourceStatusText || '(none supplied)'}\n\nPropose 4-6 candidate sources. For each: full citation, URL, quality label, a verbatim passage that would be quoted, what it shows and what it does not show, and why it matters for this gap. No consultancy sources; agentic-AI claims need 2025-2026 sources. Do NOT download anything and do NOT write any file; the speaker selects first.\n\n${MINING_NO_WRITE_INSTRUCTION}\n\n${EVIDENCE_RULES}`, { schema: MINING_CANDIDATE_SCHEMA, phase: 'Evidence mining', label: `Evidence source proposal ${i + 1}`, agentType: 'session-designer-readonly' })));
    const candidateSources: Data = [];
    proposals.forEach((r: Data, i: Data) => {
        if (!r) {
            log(`Evidence mining: source proposal for gap '${miningGaps[i]}' failed — no candidates for it.`);
            return;
        }
        r.candidates.forEach((c: Data, n: Data) => candidateSources.push({ id: `G${i + 1}-C${n + 1}`, gap: miningGaps[i], ...c }));
    });
    log(`Evidence mining: stopped for selection — ${candidateSources.length} candidate source(s) proposed, nothing downloaded, no lens run. Re-run with args.approvedSources (ids or URLs) and args.candidateSources to download the chosen ones and continue.`);
    return {
        purpose: miningPurpose,
        depth: sliceEffectiveDepth,
        stoppedForSelection: true,
        candidateSources,
        items: [],
        dropped: [],
        gaps: [],
        newSources: [],
        counts: { sourcesAdded: 0, candidates: candidateSources.length, verified: 0, dropped: 0 },
        tokens: miningTokens(cx, spentBefore),
    };
}

async function downloadApprovedSource(cx: Ctx, c: Data, i: Data) {
  const { safeAgent } = cx;
  const { EVIDENCE_RULES, conferenceName, format, miningLibraryRoot } = cx.input;
    const downloaded = await safeAgent(`Evidence mining phase 0, step 2 (download approved source) — for a ${format} at "${conferenceName}". The speaker approved exactly this candidate:\n${JSON.stringify(c)}\n\nDownload ONLY this source (fetch nothing else) into the local library at ${miningLibraryRoot}: the full text next to a README fiche per the library rule (full citation, URL, quality label, a verbatim passage, what it shows and what it does not show). Write only inside the library — do NOT touch the deck, the evidence register or any outline. Return the fiche file and the downloaded text file.\n\n${EVIDENCE_RULES}`, { schema: MINING_DOWNLOAD_SCHEMA, phase: 'Evidence mining', label: `Evidence source download ${i + 1}` });
    if (!downloaded)
        return { dropped: { lens: 'phase0', insight: c.title, stage: 'download', reason: 'download failed (agent returned nothing)' } };
    const check = await safeAgent(`Mechanical presence check. Open ${downloaded.textFile} and report whether this passage appears there verbatim (whitespace-insensitive). Do not judge meaning.\n\n${JSON.stringify([{ text: c.passage, file: downloaded.textFile }])}\n\n${MINING_NO_WRITE_INSTRUCTION}`, { schema: MINING_PRESENCE_SCHEMA, phase: 'Evidence mining', label: `Evidence download presence check ${i + 1}`, model: 'haiku', agentType: 'session-designer-readonly' });
    const ok = check && Array.isArray(check.results) && check.results.length === 1 && check.results[0].present === true;
    if (ok)
        return { source: { title: c.title, url: c.url, file: downloaded.file, qualityLabel: c.qualityLabel, id: c.id } };
    return { dropped: { lens: 'phase0', insight: c.title, stage: 'download-presence', reason: check ? `cited passage not found in the downloaded text ${downloaded.textFile}` : 'presence check failed (agent returned nothing)', file: downloaded.file } };
}

async function runMiningDownloads(cx: Ctx) {
  const { runParallelSafe } = cx;
  const { miningApprovedCandidates } = cx.input;
    const results = await runParallelSafe(miningApprovedCandidates.map((c: Data, i: Data) => () => downloadApprovedSource(cx, c, i)));
    const sources = results.filter((r: Data) => r?.source).map((r: Data) => r.source);
    const dropped = miningApprovedCandidates.flatMap((c: Data, i: Data) => results[i]?.dropped ?? (results[i] ? [] : [{ lens: 'phase0', insight: c.title, stage: 'download', reason: 'download step failed (agent returned nothing)' }]));
    return { sources, dropped };
}

export async function runMiningProposeOnly(cx: Ctx): Promise<void> {
  const { log, phase } = cx;
  const { miningGaps, miningPurpose } = cx.input;
  const st = cx.state;
  phase('Evidence mining');
  log(`Evidence mining phase 0 step 1 — purpose: ${miningPurpose}, gaps: ${miningGaps.length}; proposing candidates only.`);
  st.evidenceReport = await runMiningProposal(cx);
}

export async function runEvidenceMining(cx: Ctx): Promise<void> {
  const { log, phase, runParallelSafe, safeAgent } = cx;
  const { EVIDENCE_RULES, audienceContextText, conferenceName, evidenceTextBlock, format, language, miningApprovedCandidates, miningClaimsText, miningGaps, miningLibraryRoot, miningPurpose, miningWantsSteelman, sessionConceptBlock, sliceEffectiveDepth, slicePriorIncrement, sourceStatusText } = cx.input;
  const st = cx.state;
  phase('Evidence mining');
  log(`Evidence mining — purpose: ${miningPurpose}, depth: ${sliceEffectiveDepth}, gaps: ${miningGaps.length}.`);
  const sourceStatusPromptText: Data = sourceStatusText || '(none supplied)';
  const sessionContextBlock = `${sessionConceptBlock}${evidenceTextBlock}`;
  const spentBefore = miningSpent(cx);
  const phase0: Data = miningApprovedCandidates.length ? await runMiningDownloads(cx) : { sources: [], dropped: [] };
  const newSources = phase0.sources;
  const phase0Excluded = phase0.dropped.map((d: Data) => d.file).filter(Boolean);
  const excludedBlock: Data = phase0Excluded.length ? `\n\nDo NOT use these library files (their downloaded text failed verification): ${phase0Excluded.join(', ')}` : '';
  function buildMiningLensPrompt(lensTitle: Data, lensInstruction: Data, maxItems: Data = MINING_MAX_ITEMS) {
      return `Evidence mining lens — ${lensTitle} — for a ${format} at "${conferenceName}".\n\nAudience context (who is in the room, what they already do and know):\n${audienceContextText}\n\nSource status (already verified, do not report closed gaps again):\n${sourceStatusPromptText}\n\nLibrary root (read-only): ${miningLibraryRoot} (fiches, downloaded texts, transcripts).${sessionContextBlock}${excludedBlock}\n\n${lensInstruction}\n\nFor every item give: the insight; the sentence the speaker could say; targetMoment { kind: one of ${MINING_TARGET_KINDS.join(' | ')}, ref: the block, slide, poll or challenge it could feed }; at least one verbatim quote with the exact library file it is in and the person actually quoted (first-hand, never second-hand); and the source's quality label. At most ${maxItems} items. Where the library has no answer, list it under gaps instead of inventing one.\n\n${MINING_NO_WRITE_INSTRUCTION}\n\n${EVIDENCE_RULES}\n\nWrite the output in the language: ${language}.`;
  }
  const claimsBlock = `\n\nCore claims of the talk (from the prior increment):\n${miningClaimsText()}`;
  const steelmanLens: Data = { id: 'steelman', label: 'Evidence lens: steelman', maxItems: MINING_MAX_ITEMS, prompt: buildMiningLensPrompt('steelman the opposite', `${MINING_STEELMAN_INSTRUCTION}${claimsBlock}`) };
  const discoverLenses: Data = [
      { id: 'provocations', label: 'Evidence lens: provocations', maxItems: MINING_MAX_ITEMS, prompt: buildMiningLensPrompt('provocations and statements', 'Find findings that go against intuition and can serve as a hook, a poll, a hand-raise or the challenge for this audience.') },
      { id: 'audience-connection', label: 'Evidence lens: audience connection', maxItems: MINING_MAX_ITEMS, prompt: buildMiningLensPrompt('audience connection', 'Find what this audience recognises or experiences, drawn from the library and the audience context, as ways to connect with the room or to challenge it.') },
  ];
  const verifyLenses: Data = [
      steelmanLens,
      { id: 'personas', label: 'Evidence lens: audience personas', maxItems: MINING_PERSONA_ITEMS, gapsToQa: true, prompt: buildMiningLensPrompt('sceptical audience personas', `${MINING_PERSONAS_INSTRUCTION}${claimsBlock}`, MINING_PERSONA_ITEMS) },
      { id: 'patterns', label: 'Evidence lens: patterns', maxItems: MINING_MAX_ITEMS, needsPatternSources: true, prompt: buildMiningLensPrompt('cross-source patterns', `${MINING_PATTERNS_INSTRUCTION}${claimsBlock}`) },
  ];
  if (miningPurpose === 'verify' && !slicePriorIncrement)
      log('Evidence mining: verify without a priorIncrement - the lenses have no core claims to work from and fall back to the session concept.');
  const lensDefinitions: Data = miningPurpose === 'verify' ? verifyLenses : [...discoverLenses, ...(miningWantsSteelman ? [steelmanLens] : [])];
  const lensResults = await runParallelSafe(lensDefinitions.map((lens: Data) => () => safeAgent(lens.prompt, { schema: MINING_LENS_SCHEMA, phase: 'Evidence mining', label: lens.label, agentType: 'session-designer-readonly' })));
  const miningGapsReported: Data = [];
  const miningQaGaps: Data = [];
  const miningDropped: Data = [...phase0.dropped];
  const candidates: Data = [];
  let candidateCount: Data = 0;
  lensResults.forEach((r: Data, i: Data) => {
      const lens = lensDefinitions[i].id;
      if (!r) {
          log(`Evidence mining: lens '${lens}' failed — no items from it.`);
          miningGapsReported.push(`lens '${lens}' returned nothing`);
          return;
      }
      const lensDef = lensDefinitions[i];
      (lensDef.gapsToQa ? miningQaGaps : miningGapsReported).push(...(r.gaps || []));
      const items: Data = r.items || [];
      candidateCount += items.length;
      items.forEach((item: Data, n: Data) => {
          const problem = miningItemProblem(item, n, lensDef.maxItems, !!lensDef.needsPatternSources);
          if (problem) {
              miningDropped.push({ lens, insight: item.insight, ...problem });
              return;
          }
          candidates.push({ lens, item, index: candidates.length + 1 });
      });
  });
  const presenceResults = await runParallelSafe(candidates.map((c: Data) => () => safeAgent(`Mechanical presence check. For each quote below, open the cited file and report whether the quote appears there verbatim (whitespace-insensitive). Do not judge meaning.\n\n${JSON.stringify(c.item.quotes)}\n\n${MINING_NO_WRITE_INSTRUCTION}`, { schema: MINING_PRESENCE_SCHEMA, phase: 'Evidence mining', label: `Evidence presence check ${c.index}`, model: 'haiku', agentType: 'session-designer-readonly' })));
  const presentCandidates: Data = [];
  candidates.forEach((c: Data, i: Data) => {
      const res = presenceResults[i];
      const ok = res && Array.isArray(res.results) && res.results.length === c.item.quotes.length && res.results.every((q: Data) => q.present === true);
      if (ok)
          presentCandidates.push(c);
      else
          miningDropped.push({ lens: c.lens, insight: c.item.insight, stage: 'presence', reason: res ? `quote not found in cited file: ${(res.results || []).filter((q: Data) => q.present !== true).map((q: Data) => q.note || 'missing').join('; ') || 'result incomplete'}` : 'presence check failed (agent returned nothing)' });
  });
  const refuteResults = await runParallelSafe(presentCandidates.map((c: Data) => () => safeAgent(`Try to REFUTE this item. Is each quote attributed to the person who actually said it (not quoted second-hand)? Does the quote's context really support the insight? Is the source's quality label right? Open the cited files and check.\n\nItem: ${JSON.stringify(c.item)}\n\n${MINING_NO_WRITE_INSTRUCTION}`, { schema: MINING_REFUTE_SCHEMA, phase: 'Evidence mining', label: `Evidence refuting verifier ${c.index}`, model: 'sonnet', agentType: 'session-designer-readonly' })));
  const survivors: Data = [];
  presentCandidates.forEach((c: Data, i: Data) => {
      const v = refuteResults[i];
      if (!v) {
          miningDropped.push({ lens: c.lens, insight: c.item.insight, stage: 'refute', reason: 'refuting verifier failed (agent returned nothing)' });
          return;
      }
      if (v.attributedToRightPerson && v.contextSupportsInsight && v.qualityLabelCorrect) {
          survivors.push(c);
          return;
      }
      miningDropped.push({ lens: c.lens, insight: c.item.insight, stage: 'refute', reason: `refuted: ${v.reason}` });
  });
  const isVerifyPurpose = miningPurpose === 'verify';
  const ranked = survivors.map((c: Data, i: Data) => ({ ...c, id: `D${i + 1}` }));
  const keptItems = ranked.slice(0, MINING_MAX_ITEMS);
  for (const c of isVerifyPurpose ? [] : ranked.slice(MINING_MAX_ITEMS)) {
      miningDropped.push({ lens: c.lens, insight: c.item.insight, stage: 'over-limit', reason: `verified, but over the forced-choice limit of ${MINING_MAX_ITEMS} items` });
  }
  const tokens = miningTokens(cx, spentBefore);
  const miningCounts: Data = { sourcesAdded: newSources.length, candidates: candidateCount, verified: isVerifyPurpose ? ranked.length : keptItems.length, dropped: miningDropped.length };
  log(`Evidence mining: counts ${JSON.stringify(miningCounts)}; tokens ${tokens ? JSON.stringify(tokens) : 'not measured (no budget configured)'}.`);
  const webResearchNeeded = buildWebResearchNeeded([...miningGapsReported, ...(isVerifyPurpose ? miningQaGaps : [])], miningGaps);
  st.evidenceReport = {
      purpose: miningPurpose,
      depth: sliceEffectiveDepth,
      items: keptItems.map((c: Data) => ({ id: c.id, lens: c.lens, ...c.item })),
      dropped: miningDropped,
      gaps: miningGapsReported,
      ...(webResearchNeeded ? { webResearchNeeded } : {}),
      ...(isVerifyPurpose ? buildVerifySections(ranked, miningQaGaps) : {}),
      newSources,
      counts: miningCounts,
      tokens,
  };
}
