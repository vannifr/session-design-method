# Quickstart: replay a demo run

Goal: in a few minutes, run the method on a fictional input and read the result. No model is called and no tokens are spent: recorded answers stand in for the model, while the real method code (phase order, gates, revision routing, result assembly) runs.

CI executes every command below literally (`npm run docs:quickstart`). If a step here stops working, the build fails.

## Before you start

- Node 18 or later and a clone of this repository.
- `npm ci` once, to install the pinned development dependencies.

## 1. Build the library

```sh quickstart
npm run -s build
```

This bundles `src/` into `dist/lib.cjs`, which the adapters load.

## 2. Replay the two demo runs

```sh quickstart
node examples/demo-conference-talk/replay.js
```

Expected output:

```text expected
first: calls=22 revisionRounds=1 claim=set gates=[p2-facts: pass, p3-why-now: fail, p6-claim: pass, evidence: pass]
revised: calls=10 revisionRounds=0 claim=set gates=[p2-facts: pass, p3-why-now: pass, p6-claim: pass, evidence: pass]
Fictional demo, not real data; replay of recorded answers, no model was called
```

Read it like this:

- The first input has no first-hand story and no commitment mechanism, so gate `p3-why-now` fails. A review finding routes back to P3, one revision round runs, and the finding is still open at the end. The result lists it under `unresolvedFindings` instead of hiding it.
- The revised input adds both, the gate passes and no revision round is needed.
- Replay is byte-identical: the command exits 0 only when both results equal `examples/demo-conference-talk/expected/`.

The recordings are hand-written fixtures, so this shows the flow and proves nothing about quality. See [what conformance proves](../explanation/what-conformance-proves.md).

## 3. Run the method with your own agent

An agent is one async function. This one always answers `null`, which stands for a model that is unavailable:

```sh quickstart
node -e 'const { createNodeRunner } = require("./adapters/node-runner"); const input = require("./examples/demo-conference-talk/input.first.json"); createNodeRunner(async () => null).run(input).then((r) => console.log("spec " + r.spec + ", calls " + r.runReport.calls + ", aborted: " + r.abortedReason))'
```

Expected output:

```text expected
spec 1.0, calls 5, aborted: CIRCUIT_BREAKER_OPEN
```

The run does not crash. After 5 calls with 3 of the last 5 failing, the circuit breaker stops it and still returns a result that is valid against `schemas/result.schema.json` (SDM-021 and SDM-022 in [the specification](../../spec/SPEC.md)).

## Next steps

- Replace the stub with a real model call: [write an adapter](../how-to/write-an-adapter.md).
- Change language, brand rules or the evidence id pattern: [configure and override](../how-to/configure-and-override.md).
- Understand the arguments and the result: [CLI and arguments reference](../reference/cli-and-args.md).
