# Changelog

All notable changes are recorded here. The format follows Keep a Changelog 1.1.0 and the project follows Semantic Versioning.

## [Unreleased]

## [0.1.0] - unreleased

First tagged release; the date is set when the tag `v0.1.0` is cut.

### Added

- CI: pinned GitHub workflows for ci, scorecard and release.
- CycloneDX SBOM script, OpenSSF Scorecard threshold gate, NFR coverage check, CI pin check.
- REUSE metadata: code Apache-2.0, specification, schemas and documentation CC BY 4.0.
- Governance, code of conduct and changelog files.
- Documentation in four Diátaxis parts (tutorial, how-to, reference, explanation), README, ROADMAP and an ADR index.
- `scripts/docs-check.js`: link check, required-section check and a quickstart runner, wired into `npm run gates` and `npm test`.
