# Roadmap

This roadmap names structure and conditions, not dates. A phase starts when its conditions hold; none has a deadline.

## Non-goals

- Publishing, sending or writing anything on the speaker's behalf. The method stays read-only.
- Producing evidence. It works with the evidence the speaker supplies.
- Becoming a general agent framework or supporting other domains.
- Claiming recognition as a standard. Conformance means passing this suite.
- Guaranteeing session quality. That claim needs the live baseline comparison and human calibration.

## Phases

| Phase | Content | Starts when | Done when |
|---|---|---|---|
| 1. Pre-release | Specification 1.0, schemas, conformance suite, two adapters, offline evals, documentation. | now | Every check in CI is green on the tip of `main`. |
| 2. First tag | Tag `v0.1.0`, fill in the changelog, publish provenance and the SBOM. | Phase 1 done and the pending items in [the NFR table](docs/nfr.md) are closed or explained. | The tag exists with signed provenance. |
| 3. External reading | One reader outside the author follows the quickstart and the README without help and reports where they got stuck. | Phase 2 done. | Findings are fixed or recorded. |
| 4. Live evidence | Live baseline comparison with a generator and a scorer that are different models, plus human calibration. | A person with provider access approves the spend. | Results are recorded with their sample size, whatever they show. |
| 5. Second implementation | A second, independent implementation of the specification. | Phase 3 done and a person who is not the author wants to build one. | It passes the conformance suite at a stated level. |

## Path to a second implementation

The route is already open: write an adapter against the published contract ([how to](docs/how-to/write-an-adapter.md)), or implement the specification from scratch and run `SDM_ADAPTER=path node --test conformance/`.

What a second implementation needs from this repository:

- A specification stable enough to implement: a MUST changes only through a major version ([compatibility](spec/COMPATIBILITY.md)).
- A conformance suite that does not depend on the first implementation: the suite is locked against edits that come with code changes, and a no-op core must fail every MUST.
- Gaps found by the second implementer are fed back as specification changes with a new lock, not as private fixes.

## Good first contributions

- Read the quickstart and the README as a newcomer and open a documentation issue for every place you got stuck.
- Write an adapter for another model host ([how to](docs/how-to/write-an-adapter.md)) and run the conformance suite against it.
- Check that `npm run gates` works on macOS or Windows and report what breaks.

## Open questions

- Whether the name needs to change after the naming checks recorded in [naming](docs/naming.md).
- Whether the cost and token profile per mode can be measured without a live run.
