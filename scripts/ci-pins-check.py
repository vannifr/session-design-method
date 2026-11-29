#!/usr/bin/env python3
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
USES = re.compile(r"^\s*-?\s*uses:\s*(\S+)")
IMAGE = re.compile(r"^\s*(?:-\s*)?image:\s*(\S+)")
SHA = re.compile(r"@[0-9a-f]{40}$")
DIGEST = re.compile(r"@sha256:[0-9a-f]{64}$")
RUN_IMAGE = re.compile(r"docker run\b[^\n]*?\s([\w./-]+:[\w.-]+(?:@\S+)?)")


def scan(root):
    problems = []
    files = sorted((root / ".github" / "workflows").glob("*.yml"))
    if not files:
        return ["no CI workflow found"]
    for f in files:
        rel = f.relative_to(root)
        for n, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
            m = USES.match(line)
            if m and not m.group(1).startswith("./") and not SHA.search(m.group(1)):
                problems.append(f"{rel}:{n}: action not pinned to a sha: {m.group(1)}")
            m = IMAGE.match(line)
            if m and not DIGEST.search(m.group(1)):
                problems.append(f"{rel}:{n}: image not pinned to a digest: {m.group(1)}")
            m = RUN_IMAGE.search(line)
            if m and not DIGEST.search(m.group(1)):
                problems.append(f"{rel}:{n}: docker run image not pinned to a digest: {m.group(1)}")
    return problems


def main(argv):
    root = ROOT
    for i, a in enumerate(argv):
        if a == "--root" and i + 1 < len(argv):
            root = Path(argv[i + 1]).resolve()
    problems = scan(root)
    for p in problems:
        print(f"ci-pins-check: {p}")
    if problems:
        return 1
    print("ci-pins-check: ok")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
