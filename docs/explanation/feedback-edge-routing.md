# Why feedback-edge routing

## The problem with a waterfall

A first version of a session-design method is easy to write as a straight line: positioning, personas, claim, title, review. The weakness shows at the end. The simulated review finds that the session does not land, and the author patches the title or the abstract. But the cause is often upstream: the why-now argument was thin, the audience was misjudged, the claim was two claims. Fixing the last phase treats a symptom.

## What the method does instead

Each review finding names the phase it implicates (`routesToPhase`). The method then re-runs that phase and everything after it, together with the review, rather than editing the last output. The edge runs backwards from validation to the phase that actually caused the finding.

```text
P1 -> P3 -> P4 -> P5 -> P6 -> P7 -> P8 -> P8q -> P9 -> P10
 ^     ^     ^     ^     ^     ^     ^      ^      ^     |
 +-----+-----+-----+-----+-----+-----+------+------+-----+
            a finding returns to the phase it implicates
```

P2 (CfP mining) is never a routing target: it gathers facts, and a finding that implicates it re-runs from P3. A finding for P1 also re-runs from P3 for the same reason.

## Why it is bounded

An unbounded loop is a cost and safety problem, and a model that keeps revising can drift. So:

- At most one revision round runs per run.
- No round starts when more than 80% of the budget is spent.
- Frozen artifacts (an approved claim, title, abstract or minute plan) are not regenerated.
- Whatever is still actionable after the round is listed in `unresolvedFindings`, not hidden.

The demo shows the bounded case: the first input fails the why-now gate, one round runs, the same finding returns because the input did not change, and the result reports it as unresolved. Only the person can supply what was missing (a first-hand story, a commitment mechanism); the method cannot invent it. That is deliberate: see the evidence gate in [gates](../reference/gates.md).

## Why routing is a pure function

Deciding where a finding goes is a function of the finding and the phase order, with no I/O and no clock. That makes it testable against every severity and target, and replayable byte for byte ([ADR 0002](../adr/0002-pure-gates-and-routing.md)).

## What routing does not do

It does not judge whether the finding is right. A finding comes from a simulated persona review, which is a model output. Routing only decides, deterministically, where the work goes next.
