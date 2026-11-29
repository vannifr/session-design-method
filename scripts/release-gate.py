#!/usr/bin/env python3
import argparse
import json
import os
import re
import subprocess
import sys

STANDARD_FILES = ["CITATION.cff", "GOVERNANCE.md", "SECURITY.md", "CONTRIBUTING.md", "LICENSE"]
CONFIRMATIONS = ["author-credit", "demo-readthrough", "traceability-check", "irreversible-confirmation"]
TOP_FAMILIES = {"opus", "fable"}


def load(path):
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return None


def run(cmd, cwd, env=None):
    return subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True).returncode


def head_sha(root):
    p = subprocess.run(["git", "rev-parse", "HEAD"], cwd=root, capture_output=True, text=True)
    return p.stdout.strip() if p.returncode == 0 else None


EVIDENCE_DIR = "release/evidence/"


def sha_valid(root, sha):
    head = head_sha(root)
    if not isinstance(sha, str) or not re.fullmatch(r"[0-9a-f]{40}", sha) or not head:
        return False
    if sha == head:
        return True
    p = subprocess.run(["git", "diff", "--name-only", sha, "HEAD", "--"], cwd=root, capture_output=True, text=True)
    if p.returncode != 0:
        return False
    return all(line.startswith(EVIDENCE_DIR) for line in p.stdout.splitlines() if line)


def check_ci(root, missing):
    ci = load(os.path.join(root, "release", "evidence", "ci-head.json"))
    if not ci or ci.get("status") != "success" or not sha_valid(root, ci.get("sha")):
        missing.append("ci-head")


def check_reviews(root, missing):
    data = load(os.path.join(root, "release", "evidence", "reviews.json"))
    reviews = data.get("reviews", []) if isinstance(data, dict) else []
    good = [r for r in reviews if isinstance(r, dict) and r.get("verdict") == "pass" and r.get("reviewer") and r.get("report") and r.get("family") and sha_valid(root, r.get("sha"))]
    families = {r["family"] for r in good}
    if not families & TOP_FAMILIES:
        missing.append("review-opus-pass")
    if len(families - TOP_FAMILIES) < 1:
        missing.append("review-second-family-pass")


def check_confirmations(root, missing):
    data = load(os.path.join(root, "release", "evidence", "confirmations.json"))
    data = data if isinstance(data, dict) else {}
    for key in CONFIRMATIONS:
        c = data.get(key)
        if not (isinstance(c, dict) and c.get("by") and c.get("date")):
            missing.append("confirmation:" + key)


def check_standard(root, missing):
    for name in STANDARD_FILES:
        if not os.path.isfile(os.path.join(root, name)):
            missing.append("standard-element:" + name)


def check_npm(root, missing, warnings):
    pkg = load(os.path.join(root, "package.json"))
    if not isinstance(pkg, dict) or not pkg.get("files"):
        missing.append("npm-pack:files-allowlist")
        return
    if pkg.get("private") is True:
        warnings.append("package.json private is true: npm publish stays blocked until that is decided")
    p = subprocess.run(["npm", "pack", "--dry-run", "--json"], cwd=root, capture_output=True, text=True)
    try:
        listed = [f["path"] for f in json.loads(p.stdout)[0]["files"]]
    except (ValueError, KeyError, IndexError):
        missing.append("npm-pack:pack")
        return
    entries = [f for f in pkg["files"] if not f.startswith("!")]
    dirs = tuple(f.rstrip("/") + "/" for f in entries if f.endswith("/"))
    exact = {f for f in entries if not f.endswith("/")}
    always = ("package.json", "README", "LICENSE", "CHANGELOG")
    for f in listed:
        if not (f.startswith(dirs) or f in exact or f.startswith(always)):
            missing.append("npm-pack:outside-allowlist:" + f)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    ap.add_argument("--skip-live", action="store_true")
    a = ap.parse_args()
    root = os.path.abspath(a.root)
    missing, warnings = [], []
    if not a.skip_live:
        terms = os.environ.get("LEAKGATE_TERMS")
        if not terms:
            print("LEAKGATE_TERMS is required", file=sys.stderr)
            return 2
        env = dict(os.environ)
        if run(["python3", "scripts/leakgate.py"], root, env) != 0:
            missing.append("leakgate-worktree")
        if run(["python3", "scripts/leakgate.py", "--history", ".", "--fresh-clone"], root, env) != 0:
            missing.append("leakgate-history")
        if run(["python3", "scripts/nfr-check.py", "--strict"], root) != 0:
            missing.append("nfr-strict")
        if run(["node", "scripts/security-conformance.js"], root) != 0:
            missing.append("security-conformance")
    check_ci(root, missing)
    check_reviews(root, missing)
    check_confirmations(root, missing)
    check_standard(root, missing)
    if not a.skip_live:
        check_npm(root, missing, warnings)
    for w in warnings:
        print("warning: " + w)
    for m in missing:
        print("missing: " + m)
    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main())
