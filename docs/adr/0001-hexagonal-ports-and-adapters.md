# 0001-hexagonal-ports-and-adapters: Hexagonal architecture with ports and adapters

- Status: accepted
- Date: 2026-10-30

## Context

The method must run in the Workflow tool, against fixtures and against an instance evidence source without the core knowing which. Rule of Three and YAGNI argue against abstraction without users; the dependency direction is the one place where a seam pays off.

## Decision

The core depends only on ports (AgentRunner, EvidenceSource, Config). There is no Clock port: the core reads no time. Adapters (Workflow tool, fixtures, instance evidence source) live outside the core and are wired by the orchestrator entry. One adapter per port now, no speculative features on top.

## Alternatives considered

- Direct calls to the Workflow tool from phases: simple, but untestable without the tool.
- A plugin framework: more flexible, violates YAGNI.

## Consequences

- Core is testable with fixtures only.
- Test `core-ports-only` enforces that the core imports no adapter.
- Small indirection cost per port.
