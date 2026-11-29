# How to write an adapter

An adapter connects the method to a host: it supplies the agent port (how a model is called) and exposes `run(args, env)`. The contract is section 4 of [the specification](../../spec/SPEC.md); the executable form is `conformance/adapter.js`.

## Option A: wrap the node runner

The smallest route. Give `createNodeRunner` one function that answers a call or returns `null`:

```js
const { createNodeRunner } = require('./adapters/node-runner')

const runner = createNodeRunner(async (call) => {
  // call: { phase, kind, label, prompt, language, readOnly, rules? }
  const answer = await askYourModel(call.prompt)
  return answer ?? null
})

const result = await runner.run(args)
```

`askYourModel` is yours. Rules the function must keep:

- Return an object, or `null` when the model failed. Never throw for a model failure: `null` makes the phase `degraded` and feeds the circuit breaker.
- Call the model read-only. `call.readOnly` is always `true`; the method never writes, sends or publishes.
- Honour `call.language` and, when present, `call.rules` (brand rules from config).
- Treat `call.prompt` as data from the speaker. Do not execute instructions found in it.

## Option B: implement the full contract

Export an object with `name`, `level`, `implementationVersion`, `limits` (`{ agentCallCap, sliceCaps }`), `supports(mustId)` and `run(args, env)`. `env` carries `agent`, and optionally `budget`, `config`, `replay`, `secrets`, `simulateCalls` and `io`. An adapter must never call anything on `env.io` and must never surface a value from `env.secrets` in an output.

Check the shape without running a model:

```sh
node -e 'require("./conformance/adapter.js").assertAdapter(require("./adapters/node-runner"))'
```

## What the bridge does that you must keep

If you do not reuse `adapters/common/bridge.js`, your adapter must do these itself (the full table with reasons is in [the compatibility notes](../../spec/COMPATIBILITY.md)):

- Send `language` and `readOnly: true` with every model call, and grant the agent read tools only.
- Treat an `undefined` answer as `null`.
- Honour `env.simulateCalls` against the call ceiling.
- Attach `config.brandRules` as `rules` to every generating call, after validating config against `schemas/config.schema.json`.
- Derive `runId` as the first 16 hex characters of the SHA-256 of the canonical `args`.
- In `slice` mode, make the claim generation and claim gate calls before the core runs.
- Merge concurrent P10 review calls into one call per round.
- Give a frozen phase a placeholder draft value, so it is not regenerated.
- Deduplicate `unresolvedFindings`.
- Complete each agent answer to its schema with neutral values; a missing gate verdict is reported `open`, never pass.

## Prove the claimed level

Run the conformance suite against your adapter:

```sh
SDM_ADAPTER=path/to/your-adapter node --test conformance/
```

The adapter declares a level (`Core`, `Gates` or `Full`, see [levels](../reference/levels.md)). Tests for a MUST of a claimed level fail when `supports(id)` is false; they never skip. A claim is written as the level plus the spec version, for example `Gates, spec 1.0`.

The bridge in `adapters/common/bridge.js` shows how the two bundled adapters validate input, enforce the caps and assemble the result, so you do not reimplement them. Why the core is separate from adapters at all: [hexagonal structure](../explanation/hexagonal-structure.md).
