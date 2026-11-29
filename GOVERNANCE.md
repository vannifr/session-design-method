# Governance

## Model

One maintainer, vannifr, decides everything: scope, releases, the specification and the licence. There is no committee and no voting.

## Contributions

Small pull requests are welcome after an issue has been opened; none is promised a review and the maintainer may take weeks to reply. Locked files (see [CONTRIBUTING.md](CONTRIBUTING.md)) need an issue first. Issues are welcome as input; the maintainer decides if and when to act on them. The repository is trunk-based.

## Support

No support is promised. Security reports follow [SECURITY.md](SECURITY.md), including its response times, which are the maintainer's best effort and not a service level.

## Releases

Once the first release exists (none is tagged yet), releases are cut from `main` as a signed tag `vX.Y.Z`, under Semantic Versioning. Only the latest release and `main` receive fixes. Each release carries the bundle, the changelog excerpt and an SBOM.

## Changing the specification

The specification and the conformance suite are locked as described in [CONTRIBUTING.md](CONTRIBUTING.md); changes to them are made in separate commits and recorded in [CHANGELOG.md](CHANGELOG.md).

## End of life

If the maintainer stops maintaining the project, the repository is archived read-only and the last release stays available under its licences.

## Continuity

There is a single maintainer, so the bus factor is one. The licences (Apache-2.0 for code, CC BY 4.0 for the specification, schemas and documentation) allow anyone to fork and continue.
