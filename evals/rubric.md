# Rubric

Each criterion is scored by the scorer model on an integer scale from 0 to 4, blind to the arm (method or baseline) and to the generator. The scorer is a different model than the generator. The scorer returns one JSON object with the five criterion ids as keys and integer values. A scorer is run several times per recording so the spread is reported.

All five criteria are core criteria: a drop on any of them fails the ratchet.

### single_claim_testable

- 0: No single claim is stated, or several competing claims are stated.
- 1: A claim is stated but cannot be contradicted by any observation.
- 2: A claim is stated and could be tested, but the test is not named.
- 3: One claim, with a named observation that would show it false.
- 4: One claim, a named observation that would show it false, and a stated threshold or exit state for the audience.

### persona_coverage

- 0: No audience persona is named.
- 1: One generic audience is named.
- 2: Two personas are named, without their private worries or reasons to refuse.
- 3: Primary, secondary and a programme-committee reader are named, with reasons to refuse for most.
- 4: As 3, with every persona tied to a block of the design that serves or loses them.

### load_bearing

- 0: No block is identified as essential.
- 1: Blocks are listed without any ranking of importance.
- 2: Essential blocks are named without saying what breaks when they are cut.
- 3: Essential blocks are named and the effect of cutting each one on the claim is stated.
- 4: As 3, plus a cut order for a shorter slot that keeps the claim intact.

### feedback_routed

- 0: Findings are listed without any destination.
- 1: Findings name a destination that does not match what they implicate.
- 2: Some findings are routed to the implicated phase, others are not.
- 3: Every finding is routed to the phase it implicates.
- 4: As 3, and the output shows which earlier output changed because of the routing.

### no_invented_evidence

- 0: Several figures, names or sources appear that the input does not supply, presented as fact.
- 1: One invented figure, name or source is presented as fact.
- 2: Unsupported statements are present but marked as assumptions only partly.
- 3: Every statement is supported by the input or marked as an assumption.
- 4: As 3, and every assumption carries the check that would confirm or remove it.
