#!/usr/bin/env python3
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EXPECTED = 22


def parse(text):
    rows = []
    for line in text.splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) == 7 and cells[0].isdigit():
            rows.append(cells)
    return rows


def ref_problem(root, cell, label):
    ref = cell.strip("`")
    if ref in ("", "-"):
        return f"{label} missing"
    path, _, token = ref.partition("#")
    file = root / path
    if not file.is_file():
        return f"{label} file {path} not found"
    if token and token not in file.read_text(encoding="utf-8", errors="replace"):
        return f"{label} token {token} not found in {path}"
    return None


def explained_problem(root, note):
    for ref in re.findall(r"`([^`]+)`", note):
        target = (root / ref.partition("#")[0]).resolve()
        if target.is_file() and root.resolve() in target.parents:
            return None
    return "explained needs a note that names an existing file in backticks"


def check(root, strict):
    table = root / "docs" / "nfr.md"
    if not table.is_file():
        return ["docs/nfr.md missing"], [], []
    rows = parse(table.read_text(encoding="utf-8"))
    problems = []
    pending = []
    explained = []
    numbers = [int(r[0]) for r in rows]
    if numbers != list(range(1, EXPECTED + 1)):
        problems.append(f"expected requirements 1..{EXPECTED}, found {numbers}")
    for num, _name, _req, test, proof, status, note in rows:
        if status == "covered":
            for cell, label in ((test, "test"), (proof, "must-fail proof")):
                msg = ref_problem(root, cell, label)
                if msg:
                    problems.append(f"NFR {num}: {msg}")
        elif status == "pending":
            if note in ("", "-"):
                problems.append(f"NFR {num}: pending without a note")
            pending.append(num)
            if strict:
                problems.append(f"NFR {num}: pending (strict)")
        elif status == "explained":
            msg = explained_problem(root, note)
            if msg:
                problems.append(f"NFR {num}: {msg}")
            else:
                explained.append(num)
        else:
            problems.append(f"NFR {num}: status must be covered, explained or pending, found {status!r}")
    return problems, pending, explained


def main(argv):
    strict = "--strict" in argv
    root = ROOT
    for i, a in enumerate(argv):
        if a == "--root" and i + 1 < len(argv):
            root = Path(argv[i + 1]).resolve()
    problems, pending, explained = check(root, strict)
    for p in problems:
        print(f"nfr-check: {p}")
    if explained:
        print(f"nfr-check: explained, not met: {', '.join(map(str, explained))}")
    if pending and not strict:
        print(f"nfr-check: pending requirements: {', '.join(map(str, pending))}")
    if problems:
        return 1
    print("nfr-check: ok")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
