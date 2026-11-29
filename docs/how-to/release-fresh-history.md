# Releasing: fresh history

Use this when the repository should be published with a single clean commit instead of its working history.

## What the script does

`scripts/fresh-start.sh <target-dir>` works from a clone of the current HEAD and never touches the current repository:

1. Clones HEAD into a temporary directory.
2. Copies the tree, without `.git`, into the empty target directory.
3. Runs `git init`, sets the identity to `vannifr` with the GitHub noreply address, and makes one commit: `chore: initial public release candidate`.
4. Runs `scripts/leakgate.py --history` on the new repository and stops.

It does not add a remote and does not push.

## Run it

```sh
LEAKGATE_TERMS=<path-to-terms-file> sh scripts/fresh-start.sh ../session-design-method-fresh
```

The script exits non-zero if the target is not empty, the terms file variable is unset, or the leak gate finds anything. On success, review the new repository, create the remote yourself, and push when you are ready.

## Before publishing

Run `npm run gates` and `scripts/release-gate.py` in the new directory. Release evidence under `release/evidence/` refers to commit hashes of the old history, so regenerate it for the new commit.
