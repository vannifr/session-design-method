# Naming check

Status: done on 2026-11-28. Two checks were run and two were accepted as risk; nothing below claims a result that was not observed.

## Decision

The name "Session Design Method" is descriptive. It names a way of working and does not claim a trademark. The repository and any package keep the descriptive name, and the README and NOTICE state this disclaimer:

> "Session Design Method" is a descriptive name for a method. It is not a registered trademark and no trademark right is claimed. Other methods may use similar words.

This decision stands until a check below shows a conflict; in that case the name is changed to a distinctive one before the repository is made public.

## Checks

| Check | Date | Source | Result |
|---|---|---|---|
| GitHub repository search for the exact name | 2026-11-28 | `gh search repos session-design-method` | no other repository with this name; only the maintainer's own repositories matched |
| npm package name `session-design-method` | 2026-11-28 | `npm view session-design-method` | 404 Not Found: the name is not taken on the registry |
| Domain (.com, .org, .eu) | 2026-11-28 | none | not checked; accepted risk, the project does not use a domain |
| Trademark register (EUIPO, WIPO, USPTO) | 2026-11-28 | none | not checked; accepted risk, the name is descriptive and the project is non-commercial |

## Open checks

None. The domain and trademark rows are recorded as accepted risk; run them again before any commercial use of the name.
