# CI setup

CI runs on GitHub Actions (`.github/workflows/ci.yml`): verify, a Node 18/20/22 compatibility matrix and a deep job. GitHub Actions is the only CI. The `deep` job (mutation testing, up to 45 minutes) runs in the same workflow. Releases run from `.github/workflows/release.yml` on a signed tag.

## Leakgate terms

The leakgate reads a private terms list that stays outside the repository. In CI it comes from the repository secret `LEAKGATE_TERMS`; a pull request from another repository without that secret skips the term scan (the step prints "skipped" and passes) but still runs every other gate; a push on a fork without the secret fails that step until the fork sets its own `LEAKGATE_TERMS`.

```sh
gh secret set LEAKGATE_TERMS --repo <owner>/<repo> < "$TERMS_FILE"
```

Do not echo the file or the value.

## Verify

```sh
gh run list --repo <owner>/<repo> --limit 1
```

The newest `ci` run must be `success` for HEAD before a release.

## Pinned actions

Actions are pinned to full commit SHAs. Check that each SHA still resolves to the intended release before the first release.
