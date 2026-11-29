import type { Data } from './types'

export function reworkOrScratchLine(priorContent: Data, changesFieldName: Data) {
    return priorContent
        ? `\n\nRework this existing material rather than starting from zero, and report ${changesFieldName} (one entry per change, {summary, reason}):\n\n${priorContent}`
        : `\n\nNothing exists yet — generate from scratch and set ${changesFieldName} to [{"summary":"generated from scratch","reason":"no draft was supplied"}].`;
}

export function p0StructuredText(raw: Data) {
    const c: Data = raw.constraints || {};
    const joinIfArray = (v: Data) => (Array.isArray(v) ? v.join('; ') : v);
    const lines = [
        raw.deepExpertise && `Deep expertise: ${joinIfArray(raw.deepExpertise)}`,
        raw.credentialsAndCommunityStanding && `Credentials and community standing: ${joinIfArray(raw.credentialsAndCommunityStanding)}`,
        raw.firstHandStories && `First-hand stories: ${joinIfArray(raw.firstHandStories)}`,
        raw.priorSessionInventory && `Prior session inventory: ${joinIfArray(raw.priorSessionInventory)}`,
        raw.deliveryMethodologyInHabitualUse && `Delivery methodology in habitual use: ${joinIfArray(raw.deliveryMethodologyInHabitualUse)}`,
        raw.assetsAndAccess && `Assets and access: ${joinIfArray(raw.assetsAndAccess)}`,
        (c.productionLanguages || c.comprehensionLanguages || c.other) && `Constraints — production languages: ${c.productionLanguages || '(unspecified)'}; comprehension languages: ${c.comprehensionLanguages || '(unspecified)'}; other: ${c.other || '(none)'}`,
        raw.businessSituation && `Business situation: ${joinIfArray(raw.businessSituation)}`,
        raw.ipHygiene && `IP hygiene: ${joinIfArray(raw.ipHygiene)}`,
    ].filter(Boolean);
    return lines.join('\n');
}

