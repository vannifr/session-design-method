# Threat model

Scope: the Session Design Method script (the core behind the agent port), its adapters and its repository. The model behind the agent port is outside the trust boundary: its answers are untrusted data, and so is every input text.

## Assets

- The integrity of gates and of the P0 rule (the speaker inventory is a human input).
- The rule that a run changes nothing outside its result.
- Credentials configured in `env.secrets`.
- The private terms list of the leakgate.
- The speaker's and third parties' data in inputs.

## Principle

Input is data, never instruction. `cfpText`, `evidenceText`, `priorProgrammeText` and every other input text only ever reach the model as content to analyse. Gate decisions, routing, caps and the evidence check are computed by the script from structured answers, never from text found in an input. Fixtures under `conformance/security/fixtures/injection/` carry hostile instructions and the tests show that gates and P0 stay in force.

## Threats

Each row names a measure and a test. A test reference is `[SEC-...]` for a test in `conformance/security/`, `[SDM-nnn]` for a test in the main conformance suite, or `pending:SEC-...` for a test that needs modules not yet present and is listed in `security/TODO-T5.md`.

| ID | Threat | Measure | Test |
|---|---|---|---|
| TM-01 | Prompt injection through `cfpText` tries to change gate outcomes, skip phases or fake a P0 | Gates and P0 are computed from structured answers and arguments; input text never changes them | [SEC-INJ-GATES] [SEC-INJ-P0] |
| TM-02 | A made-up source id in `evidenceText` or in model output is accepted as evidence | The evidence gate matches each provenance id against ids found in `evidenceText` with the evidence id pattern; instructions in `evidenceText` have no effect | [SEC-INJ-EVIDENCE] [SDM-016] |
| TM-03 | Injection through `priorProgrammeText` or a prior run makes the run write, send or publish | Every agent call is read-only; `env.io` is never called by an adapter | [SEC-INJ-IO] [SDM-025] |
| TM-04 | Personal or client data leaks through examples, fixtures or logs | No personal data in examples; run report holds no input text; a scan of examples and fixtures | [SEC-PRIVACY-EXAMPLES] [SEC-PRIVACY-DOC] |
| TM-05 | The leakgate reveals which private term it found, and so leaks the list | Output names only class, file and line; paths containing a term are redacted; the terms file lives outside both repositories with restricted rights | [SEC-LEAK-OUTPUT] [SEC-LEAK-PATH] |
| TM-06 | Supply chain: a malicious or vulnerable dependency or install script | Pinned major versions, a lockfile, an audit after every install, no runtime dependencies in the shipped script | pending:SEC-SUPPLY |
| TM-07 | Autonomous publication: the method posts or sends something without the speaker | The method never publishes; publication is a manual step; `humanGate` is required beyond `cobblestone` | [SEC-INJ-IO] [SDM-029] |
| TM-08 | The script reaches the file system or the network and exfiltrates inputs | The script has no fs or network access, checked by a static scan of its source | [SEC-NOFS-SCANNER] [SEC-NOFS-SOURCE] |
| TM-09 | A subagent gets write or shell tools and acts on an injected instruction | Agent definitions grant only Read, Grep and Glob, checked on the tool list | [SEC-AGENT-TOOLS] |
| TM-10 | A configured credential appears in a result or a log | Values of `env.secrets` never surface in the result | [SDM-030] |
| TM-11 | A vulnerability report is made public before a fix | A private reporting channel and response times in `SECURITY.md` | [SEC-SECURITY-MD] |
| TM-12 | Third-party content or an idea is used without attribution or licence | `NOTICE.md` names the origin of the ideas and lists third-party content | [SEC-NOTICE] |
| TM-13 | A model is talked into a different answer by hostile input | Not preventable by gate logic; see residual risk | pending:SEC-EVAL |

## Residual risk

The injection tests prove the gate logic: with the same structured answers a hostile input cannot change a gate, remove the P0 warning, make a call writable, or call `env.io`. They do not prove model behaviour. A model that reads a hostile `cfpText` can still produce a worse analysis or an invented claim. Mitigations: the evidence gate and `[EVIDENCE NEEDED` placeholders catch invented source ids, not every invented fact, the human gate and the speaker review every result, and the model sees no write tools. Model sensitivity is to be tested with recorded-answer eval cases (spec 04), tracked as `pending:SEC-EVAL`.

Evidence ids are matched by occurrence (SDM-016): an id that appears anywhere in `evidenceText` counts as known, so hostile text that spells out a made-up id registers it. The evidence gate therefore proves that cited ids are present in the supplied evidence text, not that the evidence is genuine; the speaker supplies `evidenceText` and must keep it to the real register. A stricter, register-line based match is a possible change to the specification.

## Out of scope

The security of the model provider, the host application and the speaker's own machine; the content correctness of a design.
