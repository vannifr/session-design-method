# Privacy and data flow

## Data sent to the model provider

The method runs with a model. Everything placed in a prompt goes to the provider that serves the model: the speaker inventory, `priorProgrammeText`, `cfpText`, `evidenceText`, `sessionConceptText`, minute-plan and deck text, the prompts and the model answers. The script itself sends nothing anywhere; the host (the agent port) decides which provider receives the prompts.

The script reads no files and has no network access. It receives its inputs as arguments and returns one result.

## What must not go in

- Personal data of third parties: names, contact details, health or other sensitive data of audience members, participants, colleagues or clients.
- Client data: confidential briefs, contracts, internal figures, unpublished names of clients or events.
- Credentials: API keys, tokens, passwords.

Summarise or anonymise first. The speaker inventory is about the speaker and is supplied by the speaker.

## GDPR note for EU users

Text that identifies a person is personal data under the GDPR. If you put it into a run, you are the controller and the model provider is a processor or a separate controller, depending on its terms. You need a lawful basis, you should minimise the data, and you should check the provider's data processing agreement, retention and the location of processing. Prefer a provider and a plan that excludes your data from model training. This note is information, not legal advice.

## No personal data in examples or logs

Examples, fixtures and golden files in this repository contain no personal data: invented people only, reserved domains (`example.invalid`, `example.com`) and no real telephone numbers. The run report holds counts, identifiers derived from a hash of the inputs, and no input text. Values from `env.secrets` never appear in a result. A conformance test scans the repository's examples and fixtures for email addresses and telephone numbers.

## Retention

The script keeps nothing between runs. Whatever the host stores (transcripts, logs, replay recordings) is the host's responsibility; replay recordings contain model answers and must be treated like the inputs.
