# How to configure and override

Everything that differs between users lives in the config object, never in the core. The contract is `schemas/config.schema.json`; the normative requirements are SDM-027 and SDM-028 in [the specification](../../spec/SPEC.md).

## Pass a config

Hand it to `run` through `env.config`:

```js
const result = await runner.run(args, {
  config: {
    language: 'en',
    brandRules: [{ id: 'plain-words', rule: 'Prefer short, concrete words.', applies: ['P9'] }],
  },
})
```

An invalid config fails before any agent call, with an error naming the offending path.

## What you can set

| Key | Effect |
|---|---|
| `language` | Output language of every agent call (default `en`). |
| `brandRules` | Rules attached to every generating call as `rules`. Without config no call carries `rules`. |
| `evidence.idPattern` | Regular expression for valid evidence ids (default `^EV-[0-9]+$`). A provenance `sourceId` not matching it, or not present in `evidenceText`, fails gate `evidence`. |
| `evidence.source` | Where evidence comes from: `inline` text or an `adapter`. |
| `personaSets`, `rubrics` | Custom persona sets and review rubrics. |
| `gateThresholds` | Numeric thresholds per gate id. |
| `extraGates` | Names of additional gates your instance registers. |

The schema is the authority on exact shapes; read it before relying on a key.

## Override per run instead

Some behaviour is a per-run argument, not config: `maxAgents` tightens the call ceiling, `frozenArtifacts` keeps an approved claim, title, abstract or minute plan from being regenerated, `language` overrides the config language for one run. See [arguments](../reference/cli-and-args.md).

## What cannot be overridden

The built-in caps (60 calls per run), the read-only rule and the rule that publication is never automated. Config can only tighten caps. These are what makes a run safe to start unattended; see [gates](../reference/gates.md).
