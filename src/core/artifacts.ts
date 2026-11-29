import { bumpArtifactVersion } from '../routing/routing';
import { NO_DRAFT_CHANGES } from './constants';
import type { Ctx } from './ctx';
import type { Data } from './types';

export function applyArtifactGeneration(cx: Ctx, key: Data, freezeKey: Data, generated: Data, hadDraftInput: Data) {
  const { log } = cx;
  const { artifactVersionStarts, frozen } = cx.input;
  const st = cx.state;
    if (!generated)
        return;
    if (frozen.has(freezeKey) && st.artifactState[key]) {
        log(`${key} artifact is frozen (${freezeKey}) — new content from this round was discarded and logged as a report-only conflict, not applied.`);
        return;
    }
    const version: Data = st.artifactState[key] ? bumpArtifactVersion(st.artifactState[key].version) : (artifactVersionStarts[key] || 'v0.1');
    const changesIfSupplied: Data = generated.changes?.length ? generated.changes : NO_DRAFT_CHANGES;
    const changes: Data = hadDraftInput ? changesIfSupplied : NO_DRAFT_CHANGES;
    st.artifactState[key] = { version, content: generated.content, changes };
}
