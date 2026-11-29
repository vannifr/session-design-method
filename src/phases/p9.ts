import type { Ctx } from '../core/ctx';
import type { Data } from '../core/types';
import { TITLE_ABSTRACT_SCHEMA, TITLE_AUDIT_SCHEMA } from '../schemas/schemas';

export async function runP9(cx: Ctx) {
  const { log, safeAgent } = cx;
  const { EVIDENCE_RULES, conferenceName, evidenceTextBlock, existingDraft, format, frozen, isDeliveryMode, language, sessionConceptBlock } = cx.input;
  const st = cx.state;
    const hasExisting = existingDraft.title && existingDraft.abstract;
    const isFrozen: Data = frozen.has('title') || frozen.has('abstract');
    if (isDeliveryMode && !hasExisting) {
        log('Delivery mode — P9 does not regenerate title/abstract (title freezes at submission); no existingDraft.title/abstract was supplied to audit either, so titleAbstract stays null.');
        return null;
    }
    if (hasExisting) {
        const audit = await safeAgent(`P9 audit — a title and abstract already exist for a ${format} at "${conferenceName}"${isFrozen ? ' and are FROZEN (already submitted/committed) — evaluate only, do not propose a replacement unless the failure is severe enough to be worth raising anyway' : ''}.\n\nTitle: ${existingDraft.title}\nAbstract: ${existingDraft.abstract}\n\nRegister to match (P1): ${JSON.stringify(st.forensics)}\nImplicit selection criteria (P2): ${JSON.stringify(st.cfpMining)}\nSingle claim (P6): ${st.claim || '[none passed gate]'}\nLoad-bearing block (P7): ${JSON.stringify(st.loadBearing)}\n\nCan a reviewer cutting many submissions down see in ten seconds why this earns a slot? Is the abstract honest about what P7 actually established (not claiming skill acquisition from what's really a diagnostic, etc.)? Does the title respect freeze-point discipline (not committing to build specifics that could still change)? Does the abstract map onto the CfP's own implicit selection criteria? If it fails and is NOT frozen, propose up to 5 alternative candidates; if frozen, still name the gap honestly but mark it as informational only. Additionally, report unsupportedClaims: factual claims present in the existing title/abstract that no supplied input (P0, P1, P2, P6, P7) actually supports.${sessionConceptBlock}${evidenceTextBlock}\n\n${EVIDENCE_RULES}\n\nWrite the output in the language: ${language}.`, { schema: TITLE_AUDIT_SCHEMA, phase: 'Validation', label: 'P9 title/abstract audit' });
        if (!audit) {
            log('P9 audit — agent call failed (likely rate limit). Returning existing title/abstract unaudited, flagged failed.');
            return { mode: 'audit', hasExisting: true, isFrozen, auditFailed: true, finalTitle: existingDraft.title, abstract: existingDraft.abstract };
        }
        return { mode: 'audit', hasExisting: true, isFrozen, ...audit, finalTitle: existingDraft.title, abstract: existingDraft.abstract };
    }
    const generated = await safeAgent(`P9 — title and abstract, written LAST, for a ${format} at "${conferenceName}".\n\nRegister (P1): ${JSON.stringify(st.forensics)}\nImplicit selection criteria (P2): ${JSON.stringify(st.cfpMining)}\nSingle claim (P6): ${st.claim || '[none passed gate yet]'}\nLoad-bearing block (P7): ${JSON.stringify(st.loadBearing)}\n\nGenerate exactly ten candidate titles, discard the first five (the obvious ones), pick the final title from candidates 6-10 only. Must not commit to build specifics that could still change. Prefer self-implicating over accusatory. Omit methodology brand names unless they demonstrably help — concrete evidence of interactivity usually outperforms a named-method title. Write the abstract honest about what P7 actually established, mapped explicitly onto the CfP's implicit selection criteria.${sessionConceptBlock}${evidenceTextBlock}\n\n${EVIDENCE_RULES}\n\nWrite the output in the language: ${language}.`, { schema: TITLE_ABSTRACT_SCHEMA, phase: 'Validation', label: 'P9 title + abstract' });
    if (!generated) {
        log('P9 — agent call failed (likely rate limit). No title/abstract generated this round.');
        return { mode: 'generated', hasExisting: false, isFrozen: false, generationFailed: true, finalTitle: null, abstract: null };
    }
    return { mode: 'generated', hasExisting: false, isFrozen: false, ...generated };
}
