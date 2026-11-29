# Why a hexagonal structure

## The seam that earns its place

The method has one dependency that changes between users: how a model is called. Hosts differ (a workflow tool, a plain Node process, a test), and a test must run without any model at all. So the core depends only on ports, and adapters sit outside it. There is no abstraction beyond what a second user needs: one adapter per port, no plugin framework ([ADR 0001](../adr/0001-hexagonal-ports-and-adapters.md)).

```text
adapters (workflow tool, node runner, your own)
      |  agent(call) -> object | null
      v
orchestrator -> flow -> phases -> gates, routing, schemas -> core
```

## Layers

Lowest first: core, phases, modes, flow, orchestrator. Phases never import each other. Modes (retro, mining, slice) never import each other except a shared module. The orchestrator only selects a mode and assembles the result. A run context object is built once per run and passed explicitly, so no module-level mutable state exists and two runs cannot leak into each other ([ADR 0012](../adr/0012-phase-modules-and-run-context.md)).

These rules are not a convention: `npm run depcruise` enforces them, and `npm run must-fail:gates` plants one violation per rule to prove the check can fail.

## Pure where it can be

Gates, routing and schema validation are pure functions. Only the orchestrator calls an agent. Same input and same recorded answers give the same output, which is what replay relies on.

## Safety as structure

The agent port gives the core a read-only way to reach a model. The core has no file or network access, and the `env.io` functions exist only so a test can prove an adapter never calls them. Safety properties that live in the structure cannot be bypassed by a prompt.

## One bundle

The source is TypeScript compiled into a single bundle that every adapter loads, so there is one implementation of the method rather than one per host ([ADR 0003](../adr/0003-typescript-strict-single-bundle.md), [ADR 0011](../adr/0011-vendored-byte-identical-bundle.md)). How to add an adapter: [write an adapter](../how-to/write-an-adapter.md).
