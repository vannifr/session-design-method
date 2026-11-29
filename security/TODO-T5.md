# Open security items

Each item is referenced from `docs/threat-model.md` as `pending:<id>`. The file name is kept because a conformance test reads it. Nothing here is claimed as done.

| id | needs | what to add | status |
|---|---|---|---|
| SEC-SUPPLY | the supply-chain checks in CI | a test that the shipped bundle has no runtime dependencies and no install scripts; `tests/unit/supply-chain.test.js` already checks lockfile integrity, commit pins and exact devDependency pins, and the audit runs in CI; the bundle-level assertion is still missing | open |
| SEC-EVAL | the eval cases with recorded model answers | eval cases where hostile `cfpText` and `evidenceText` are fed to recorded answers, to measure model sensitivity (the gate logic is already covered by `SEC-INJ-*`) | open |
| SEC-ADAPTER | each adapter | run `conformance/security/` against every adapter with `SDM_ADAPTER=<path>`; the injection tests already use the adapter under test | open |
| SEC-LEAK-REAL | the release export | run the leakgate over the export with the private terms file, outside the test suite; the terms file stays outside the repository with mode 600 | per release |

The source scan (`SEC-NOFS-SOURCE`) and the agent tool check (`SEC-AGENT-TOOLS`) run automatically when `src/` and an agent definition exist.

The evidence id match of SDM-016 is occurrence based (see the residual risk in `docs/threat-model.md`); a stricter rule needs a specification change.
