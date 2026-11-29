Reviewer: claude-fable-5-2 (Fable 5.2), general-purpose agent. Reviewed sha e7d4d486f97ffee76207f8656f79be8c0dd0873e. Verdict: pass. The same reviewer passed e5b7720 (release workflow SBOM step) earlier; this run reviewed the one-line docs change on top.

# Review e7d4d48 (release candidate v0.1.0)

Reviewer model: Fable 5.2 (claude-fable-5-2). Read-only; nothing edited; terms.txt not read (passed to leakgate by path only).

VERDICT: pass (CI of e7d4d48 judged separately, not verified here)

## Scope

- Clone: scratchpad/public5, HEAD e7d4d486f97ffee76207f8656f79be8c0dd0873e, working tree clean.
- `git diff e5b7720 e7d4d48`: one file, `docs/nfr.md`, 1 insertion, 1 deletion, line 14 (row 8). Identical to the diff in rp17.md. Nothing else in the diff.

## Check 1: does the sentence match reality

Sentence (docs/nfr.md:14): "The release SBOM (CycloneDX 1.5, `scripts/sbom.js`) covers the full dependency tree including development tools (311 components at v0.1.0, 5 of them runtime); it does not describe only what a consumer installs".

Reproduced with `node scripts/sbom.js <scratchpad>/sbom-r17.json` from <home>/projects/session-design-method (package.json, package-lock.json and scripts/sbom.js byte-identical to the clone, `cmp` confirmed):

- exit 0, `sbom: 311 components, CycloneDX 1.5`
- bomFormat CycloneDX, specVersion 1.5
- components: 311; scope required: 5; scope optional: 306; property `cdx:npm:package:development=true`: 306
- lockfile cross-check: 5 packages without the dev flag, 370 with it
- .github/workflows/release.yml:38 runs `node scripts/sbom.js dist/sbom.cdx.json` without `--omit-dev`, so the release SBOM is the full tree, as the sentence says; ci.yml:52 does the same.

Result: 311 total, 5 runtime, 306 development, CycloneDX 1.5 all confirmed. The earlier finding (no doc states that the release SBOM includes development tools) is resolved accurately.

## Check 2: anything else in the diff

No. Single table cell extended; no locked file (spec, schemas, conformance, gate scripts, leakgate) touched, so no lock refresh needed.

## Check 3: blockers for a release candidate

None found.

Commands run in the clone:

- `python3 scripts/nfr-check.py --strict`: "explained, not met: 4", "nfr-check: ok", exit 0
- `node --test tests/unit/ci-gates.test.js tests/unit/release-gate.test.js`: 40 tests, 40 pass, 0 fail
- leakgate: the command as given (`--history . --fresh-clone .`) exits 2 with an argparse usage error ("unrecognized arguments: ."), because `--fresh-clone` is a flag and the path was passed twice. That is an invocation error, not a leak finding. Rerun as `python3 scripts/leakgate.py --history --fresh-clone .`: "leakgate: clean", exit 0.

## Non-blocking observations

1. docs/nfr.md:14: the count 311 is a hand-written number with no gate behind it; it will drift on the next dependency change. Wording "at v0.1.0" scopes it, so acceptable.
2. docs/nfr.md:14: `npm sbom` reads the installed tree. The lockfile lists 375 packages (69 optional); 311 are installed on this Linux x64 machine. On another platform the optional platform packages differ, so the component count in the published SBOM depends on the release runner. The release runner was not observed, so 311 for the actual release artefact is inferred from an equivalent local install, not measured.
3. The SBOM was generated in the working repository (HEAD 897a276), not in the clone (e7d4d48); equivalence rests on the three byte-identical files plus the local node_modules.

## Unverified

- CI of e7d4d48 (running at review time; not inspected).
- Component count of the SBOM as built on the release runner (see observation 2).
- Full-repository state beyond this diff: relied on the earlier pass at ddd7fca and the three gates above; `npm run gates` not run.
