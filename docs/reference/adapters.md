# Reference: bundled adapters

An adapter connects the method to a program that calls a model. Two are included; both wrap the same core (`dist/lib.cjs` or the single-file bundle). How to write another: [write an adapter](../how-to/write-an-adapter.md).

| | Workflow tool adapter | Node runner |
|---|---|---|
| What it is | Runs the single-file bundle `dist/session-design-method.js` as a Claude Code Workflow tool script, with the read-only agent `session-designer-readonly`. | A library that runs the core in plain Node; you give it one function that answers a model call or returns `null`. |
| Conformance level claimed | `Full` in code (`level: 'Full'`), with the one known `slice` mode gap | `Full` in code (`level: 'Full'`), with the same gap |
| Runtime requirement | Claude Code with the Workflow tool; Node 18 or later for the conformance suite | Node 18 or later (`engines` in `package.json`) and your own model call function |
| Status | Version 0.x, no external user yet | Version 0.x, no external user yet |
| Entry point | `adapters/workflow-tool/index.js` | `adapters/node-runner/index.js` (`createNodeRunner`) |
| Adapter version | `workflow-tool-0.1.0` | `node-runner-0.1.0` |

Both adapters share `adapters/common/bridge.js`. The wording about levels: [Conformance levels](levels.md) and [compatibility notes](../../spec/COMPATIBILITY.md) state that both claim Full, and name the gap: in `slice` mode the bundled core takes the slice claim as input instead of generating it, and the bridge makes that call before the core runs. Core and Gates are the levels below Full, so they are claimed too.

## Versions and compatibility

| Item | Value | Source |
|---|---|---|
| Specification version | `1.0` | `spec/SPEC.md` |
| Package version | `0.0.0` (package is private, not published) | `package.json` |
| Node versions tested in CI | 18, 20, 22 (`npm run conformance:all` on each) | `.github/workflows/ci.yml`, job `compat` |
| Minimum Node | 18 | `engines` in `package.json` |
