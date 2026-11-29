# Security policy

## Reporting a vulnerability

Use GitHub private vulnerability reporting: open the Security tab of this repository and choose "Report a vulnerability". Do not open a public issue for a vulnerability and do not post details in discussions. If the "Report a vulnerability" button is missing, open an issue titled "security contact request" without any details and the maintainer will arrange a private channel.

A report should state the affected version or commit, the impact, and the steps or input that reproduce it.

## Response times

- Acknowledgement within 5 working days.
- First assessment (accepted, not a vulnerability, or more information needed) within 14 days.
- A fix or a documented mitigation within 90 days; the reporter is told before the fix is released, and coordinated disclosure is agreed with the reporter.

These are the commitments of a single maintainer, not a service level agreement.

## Scope

In scope: the specification, the schemas, the conformance suite, the scripts and the implementation in this repository, including ways to make a run bypass a gate, write or send anything outside its result, reach the file system or the network, or leak a configured credential.

Out of scope: the behaviour of a model provider, and findings that only show that a model can be talked into a different answer. That is a residual risk described in [docs/threat-model.md](docs/threat-model.md).

## Supported versions

Only the latest release and the main branch receive fixes.

## Hardening already in place

See [docs/threat-model.md](docs/threat-model.md) for the threats, the measures and the tests that check them, and [docs/privacy.md](docs/privacy.md) for the data flow.
