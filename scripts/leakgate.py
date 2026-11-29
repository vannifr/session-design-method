#!/usr/bin/env python3
import argparse
import bz2
import gzip
import io
import json
import lzma
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import unicodedata
import zipfile
import zlib

MAX_DEPTH = 4
MAX_INFLATE = 256 * 1024 * 1024

MATCHER = None

RESERVED_EMAIL = re.compile(
    r"@(?:[A-Za-z0-9-]+\.)*(?:example\.(?:com|net|org)|(?:example|invalid|test|localhost))$",
    re.IGNORECASE,
)

TOKEN_PATTERNS = [
    re.compile(r"gh[pousr]_[A-Za-z0-9]{30,}"),
    re.compile(r"github_pat_[A-Za-z0-9_]{40,}"),
    re.compile(r"AKIA[0-9A-Z]{16}"),
    re.compile(r"sk-[A-Za-z0-9_-]{20,}"),
    re.compile(r"xox[baprs]-[A-Za-z0-9-]{10,}"),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    re.compile(r"eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}"),
    re.compile(r"(?i)\b(api[_-]?key|secret|token|password)\b\s*[:=]\s*[\"'][A-Za-z0-9_\-/+=]{16,}[\"']"),
]


class TermsError(Exception):
    pass


def norm1(text):
    text = unicodedata.normalize("NFKC", text)
    return "".join(c for c in text if unicodedata.category(c) != "Cf")


def norm2(text):
    return norm1(text).casefold()


class Rule:
    def __init__(self, cls, kind, rx, rx_ns=None):
        self.cls = cls
        self.kind = kind
        self.rx = rx
        self.rx_ns = rx_ns


class Matcher:
    def __init__(self, rules, allow, literals=frozenset()):
        self.rules = rules
        self.allow = allow
        self.literals = literals

    def _allowed(self, text, cls=None):
        if cls == "email" and (RESERVED_EMAIL.search(text) or text.casefold() in self.literals):
            return True
        return any(a.search(text) for a in self.allow)

    def classes(self, text, nospace=False):
        n1 = norm1(text)
        n2 = n1.casefold()
        n3 = re.sub(r"\s+", "", n2) if nospace else None
        out = []
        for r in self.rules:
            if r.kind == "plain":
                hit = r.rx.search(n2)
                if not hit and n3 is not None and r.rx_ns is not None:
                    hit = r.rx_ns.search(n3)
            else:
                hit = None
                for m in r.rx.finditer(n1):
                    if not self._allowed(m.group(0), r.cls):
                        hit = m
                        break
            if hit and (r.kind != "plain" or not self._allowed(hit.group(0), r.cls)):
                out.append(r.cls)
        return out

    def matches(self, text):
        return bool(self.classes(text, nospace=False))

    def redact(self, where):
        parts = re.split(r"([/!:@\\])", where)
        res = []
        for p in parts:
            if p and p not in "/!:@\\" and self.classes(p, nospace=True):
                res.append("<redacted>")
            else:
                res.append(p)
        return "".join(res)


def load_matcher():
    path = os.environ.get("LEAKGATE_TERMS", "")
    if not path:
        raise TermsError("LEAKGATE_TERMS is not set")
    if not os.path.isfile(path):
        raise TermsError("terms file missing")
    rules = []
    allow = []
    cls = "term"
    with open(path, encoding="utf-8") as fh:
        for raw in fh:
            line = raw.rstrip("\n")
            if not line.strip():
                continue
            if line.startswith("#"):
                m = re.match(r"#\s*class:\s*(\S+)", line)
                if m:
                    cls = m.group(1)
                continue
            if line.startswith("allow:"):
                allow.append(re.compile(line[6:]))
            elif line.startswith("re:"):
                rules.append(Rule(cls, "regex", re.compile(line[3:])))
            else:
                t = norm2(line)
                pat = re.escape(t)
                if len(t) <= 6:
                    pat = r"(?<!\w)" + pat + r"(?!\w)"
                ns = None
                t_ns = re.sub(r"\s+", "", t)
                if len(t_ns) >= 7:
                    ns = re.compile(re.escape(t_ns))
                rules.append(Rule(cls, "plain", re.compile(pat), ns))
    if not rules:
        raise TermsError("terms file has no terms")
    for p in TOKEN_PATTERNS:
        rules.append(Rule("token", "regex", p))
    return Matcher(rules, allow, load_literals())


ADDRESS = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")


def load_literals():
    path = os.environ.get("LEAKGATE_ALLOW") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "leakgate-allow.txt")
    if not os.path.isfile(path):
        return frozenset()
    out = set()
    with open(path, encoding="utf-8") as fh:
        for raw in fh:
            line = raw.rstrip("\n")
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            addr, sep, reason = line.partition("\t")
            addr = addr.strip()
            if not sep or not reason.strip() or not ADDRESS.fullmatch(addr):
                raise TermsError("allowlist line invalid: exact address, tab, reason required")
            out.add(addr.casefold())
    return frozenset(out)


class Findings:
    def __init__(self, matcher):
        self.m = matcher
        self.items = set()

    def add(self, cls, where, line):
        self.items.add((self.m.redact(where), line, cls))

    def has(self, where, cls):
        w = self.m.redact(where)
        return any(i[0] == w and i[2] == cls and i[1] > 0 for i in self.items)

    def report(self):
        for where, line, cls in sorted(self.items, key=lambda x: (x[0], x[1], x[2])):
            print(f"FOUND class={cls} at={where}:{line}")


def scan_text(text, where, m, findings):
    for n, line in enumerate(text.split("\n"), 1):
        for cls in m.classes(line):
            findings.add(cls, where, n)
    collapsed = " ".join(text.split())
    for cls in set(m.classes(collapsed, nospace=True)):
        if not findings.has(where, cls):
            findings.add(cls, where, 0)


def decodings(data):
    texts = [data.decode("utf-8", errors="ignore")]
    if data[:4] in (b"\xff\xfe\x00\x00", b"\x00\x00\xfe\xff"):
        texts.append(data.decode("utf-32", errors="ignore"))
    elif data[:2] in (b"\xff\xfe", b"\xfe\xff"):
        texts.append(data.decode("utf-16", errors="ignore"))
    elif len(data) >= 4 and data.count(b"\x00") > len(data) // 8:
        for enc in ("utf-16-le", "utf-16-be", "utf-32-le", "utf-32-be"):
            texts.append(data.decode(enc, errors="ignore"))
    return texts


def inflate(decomp_fn, data):
    try:
        out = decomp_fn(data)
    except (OSError, EOFError, ValueError, zlib.error, lzma.LZMAError):
        return None
    return out


def scan_blob(data, where, m, findings, depth=0):
    for text in decodings(data):
        scan_text(text, where, m, findings)
    if depth >= MAX_DEPTH:
        return
    try:
        if data[:4] in (b"PK\x03\x04", b"PK\x05\x06"):
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                for info in z.infolist():
                    w = f"{where}!{info.filename}"
                    scan_text(info.filename, w, m, findings)
                    if info.is_dir():
                        continue
                    if info.file_size > MAX_INFLATE:
                        findings.add("archive-too-large", w, 0)
                        continue
                    scan_blob(z.read(info), w, m, findings, depth + 1)
        elif data[:2] == b"\x1f\x8b":
            d = zlib.decompressobj(16 + zlib.MAX_WBITS)
            out = d.decompress(data, MAX_INFLATE + 1)
            if len(out) > MAX_INFLATE:
                findings.add("archive-too-large", where, 0)
            else:
                scan_blob(out, where + "!gz", m, findings, depth + 1)
        elif data[:3] == b"BZh":
            d = bz2.BZ2Decompressor()
            out = d.decompress(data, MAX_INFLATE + 1)
            if len(out) > MAX_INFLATE:
                findings.add("archive-too-large", where, 0)
            else:
                scan_blob(out, where + "!bz2", m, findings, depth + 1)
        elif data[:6] == b"\xfd7zXZ\x00":
            d = lzma.LZMADecompressor()
            out = d.decompress(data, MAX_INFLATE + 1)
            if len(out) > MAX_INFLATE:
                findings.add("archive-too-large", where, 0)
            else:
                scan_blob(out, where + "!xz", m, findings, depth + 1)
        elif len(data) >= 512 and data[257:262] == b"ustar":
            with tarfile.open(fileobj=io.BytesIO(data)) as t:
                for member in t.getmembers():
                    w = f"{where}!{member.name}"
                    scan_text(member.name, w, m, findings)
                    if member.issym() or member.islnk():
                        scan_text(member.linkname, w + "->link", m, findings)
                    elif member.isfile():
                        if member.size > MAX_INFLATE:
                            findings.add("archive-too-large", w, 0)
                        else:
                            scan_blob(t.extractfile(member).read(), w, m, findings, depth + 1)
    except (zipfile.BadZipFile, tarfile.TarError, OSError, EOFError, ValueError, zlib.error, lzma.LZMAError, RuntimeError, NotImplementedError):
        findings.add("unreadable-archive", where, 0)


def git(repo, *args, data=None):
    return subprocess.run(["git", "-C", repo, *args], capture_output=True, check=True, input=data).stdout


def is_git_repo(path):
    r = subprocess.run(["git", "-C", path, "rev-parse", "--git-dir"], capture_output=True)
    return r.returncode == 0


def repo_root(path):
    if not is_git_repo(path):
        return False
    top = git(path, "rev-parse", "--show-toplevel").decode("utf-8", errors="ignore").strip()
    return os.path.realpath(top) == os.path.realpath(path)


def git_files(root, args):
    out = git(root, "ls-files", "-z", *args).decode("utf-8", errors="surrogateescape")
    return [p for p in out.split("\0") if p]


def tracked_files(root):
    if not repo_root(root):
        return None
    return set(git_files(root, ["-c"]))


def shippable_files(root):
    if not repo_root(root):
        return None
    return sorted(set(git_files(root, ["-c", "-o", "--exclude-standard"])))


def check_symlink(root, relp, rel, listed, findings):
    full = os.path.join(root, relp)
    scan_text(os.readlink(full), rel + "->link", MATCHER, findings)
    if not os.path.exists(full):
        return
    target = os.path.realpath(full)
    base = os.path.realpath(root)
    if not (target == base or target.startswith(base + os.sep)):
        findings.add("symlink-outside", rel, 0)
        return
    if listed is not None:
        tr = os.path.relpath(target, base)
        if os.path.isdir(target):
            if not any(f.startswith(tr + os.sep) for f in listed):
                findings.add("symlink-ignored-target", rel, 0)
        elif tr not in listed:
            findings.add("symlink-ignored-target", rel, 0)


def scan_tree(root, m, findings, label="", tracked=None, listing=None):
    global MATCHER
    MATCHER = m
    if listing is not None:
        listed = set(listing)
        seen_dirs = set()
        for relp in listing:
            full = os.path.join(root, relp)
            rel = label + relp
            if not (os.path.lexists(full)):
                continue
            parts = relp.split(os.sep)
            for i in range(1, len(parts)):
                d = os.sep.join(parts[:i])
                if d not in seen_dirs:
                    seen_dirs.add(d)
                    scan_text(d, label + d, m, findings)
            scan_text(relp, rel, m, findings)
            if os.path.basename(relp) == ".gitmodules":
                findings.add("submodule", rel, 0)
            if os.path.islink(full):
                check_symlink(root, relp, rel, listed, findings)
                continue
            if os.path.isdir(full):
                continue
            if tracked is not None and relp.endswith(".pyc") and relp not in tracked:
                continue
            with open(full, "rb") as fh:
                data = fh.read()
            scan_blob(data, rel, m, findings)
        return
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d != ".git"]
        for d in dirnames:
            full = os.path.join(dirpath, d)
            rel = label + os.path.relpath(full, root)
            scan_text(os.path.relpath(full, root), rel, m, findings)
            if os.path.islink(full):
                scan_text(os.readlink(full), rel + "->link", m, findings)
        for fn in filenames:
            full = os.path.join(dirpath, fn)
            relp = os.path.relpath(full, root)
            rel = label + relp
            scan_text(relp, rel, m, findings)
            if fn == ".gitmodules":
                findings.add("submodule", rel, 0)
            if os.path.islink(full):
                scan_text(os.readlink(full), rel + "->link", m, findings)
                continue
            with open(full, "rb") as fh:
                data = fh.read()
            scan_blob(data, rel, m, findings)


def scan_history(repo, m, findings):
    if not is_git_repo(repo):
        raise TermsError("not a git repository")
    shallow = git(repo, "rev-parse", "--is-shallow-repository").decode().strip()
    if shallow != "false":
        raise TermsError("shallow clone, history incomplete")
    sep = "\x1eCOMMIT "
    out = git(repo, "log", "-p", "--text", "--all", "--no-color", "-M", "--no-ext-diff", "--notes=*", f"--format={sep}%h%n%an <%ae>%n%cn <%ce>%n%B%x1f").decode("utf-8", errors="ignore")
    for chunk in out.split(sep)[1:]:
        sha, _, rest = chunk.partition("\n")
        head, _, patch = rest.partition("\x1f")
        scan_text(head, f"commit-{sha}:message", m, findings)
        cur = "?"
        old_n = new_n = 0
        for line in patch.split("\n"):
            if line.startswith("diff --git "):
                cur = line.split(" b/", 1)[-1]
                scan_text(line, f"commit-{sha}:{cur}", m, findings)
                continue
            if line.startswith(("+++ ", "--- ", "index ", "new file", "deleted file", "similarity", "rename ", "old mode", "new mode")):
                if line.startswith(("rename ", "+++ ", "--- ")):
                    scan_text(line, f"commit-{sha}:{cur}", m, findings)
                continue
            mm = re.match(r"@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@", line)
            if mm:
                old_n, new_n = int(mm.group(1)), int(mm.group(2))
                continue
            if line.startswith("-"):
                n = old_n
                old_n += 1
            elif line.startswith("+"):
                n = new_n
                new_n += 1
            else:
                n = new_n
                old_n += 1
                new_n += 1
            for cls in m.classes(line[1:]):
                findings.add(cls, f"commit-{sha}:{cur}", n)
    scan_objects(repo, m, findings)
    refs = git(repo, "for-each-ref", "--format=%(refname)%0a%(taggername) %(taggeremail)%0a%(contents)%1f").decode("utf-8", errors="ignore")
    for chunk in refs.split("\x1f"):
        chunk = chunk.strip("\n")
        if chunk:
            name = chunk.split("\n", 1)[0]
            scan_text(chunk, "ref:" + name, m, findings)


def scan_objects(repo, m, findings):
    listing = git(repo, "rev-list", "--objects", "--all", "--reflog").decode("utf-8", errors="ignore")
    paths = {}
    for line in listing.split("\n"):
        if not line:
            continue
        sha, _, path = line.partition(" ")
        if sha not in paths or (path and not paths[sha]):
            paths[sha] = path
    if not paths:
        return
    shas = list(paths)
    blob = git(repo, "cat-file", "--batch", data=("\n".join(shas) + "\n").encode())
    pos = 0
    while pos < len(blob):
        eol = blob.index(b"\n", pos)
        header = blob[pos:eol].decode().split()
        pos = eol + 1
        if len(header) < 3 or header[1] == "missing":
            continue
        sha, typ, size = header[0], header[1], int(header[2])
        data = blob[pos:pos + size]
        pos += size + 1
        path = paths.get(sha, "")
        where = f"object-{sha[:7]}:{path or typ}"
        if path.endswith(".gitmodules"):
            findings.add("submodule", where, 0)
        if path:
            scan_text(path, where, m, findings)
        if typ == "tree":
            continue
        scan_blob(data, where, m, findings)


def gitleaks_scan(path, history, findings, tracked=None, listing=None):
    exe = shutil.which("gitleaks")
    if not exe:
        return
    with tempfile.TemporaryDirectory() as tmp:
        report = os.path.join(tmp, "r.json")
        sub = "git" if history else "dir"
        args = [exe, sub, "--no-color", "--redact", "--no-banner", "--report-format", "json", "--report-path", report, path]
        rc = subprocess.run(args, capture_output=True).returncode
        if rc != 0 and os.path.isfile(report):
            try:
                with open(report, encoding="utf-8") as fh:
                    for f in json.load(fh) or []:
                        fpath = f.get("File", "?")
                        if not history and listing is not None:
                            rel = os.path.relpath(fpath, path) if os.path.isabs(fpath) else fpath
                            if rel not in listing:
                                continue
                            if tracked is not None and rel.endswith(".pyc") and rel not in tracked:
                                continue
                        findings.add("token", f"gitleaks:{fpath}", f.get("StartLine", 0))
            except (ValueError, OSError):
                findings.add("token", "gitleaks:report-unreadable", 0)
        elif rc not in (0, 1):
            findings.add("scanner-error", "gitleaks", 0)


def main(argv=None):
    ap = argparse.ArgumentParser(prog="leakgate")
    ap.add_argument("path", nargs="?", default=".")
    ap.add_argument("--history", action="store_true")
    ap.add_argument("--releases", help="directory with release assets")
    ap.add_argument("--fresh-clone", action="store_true")
    args = ap.parse_args(argv)
    try:
        m = load_matcher()
    except TermsError as e:
        print(f"leakgate: {e}", file=sys.stderr)
        return 2
    if not os.path.isdir(args.path):
        print("leakgate: path is not a directory", file=sys.stderr)
        return 2
    findings = Findings(m)
    tracked = tracked_files(args.path)
    listing = shippable_files(args.path)
    scan_tree(args.path, m, findings, tracked=tracked, listing=listing)
    gitleaks_scan(args.path, False, findings, tracked, None if listing is None else set(listing))
    if args.fresh_clone and not args.history:
        print("leakgate: --fresh-clone requires --history", file=sys.stderr)
        return 2
    if args.history:
        try:
            with tempfile.TemporaryDirectory() as tmp:
                target = args.path
                if args.fresh_clone:
                    target = os.path.join(tmp, "clone.git")
                    subprocess.run(["git", "clone", "--quiet", "--no-local", "--mirror", args.path, target], capture_output=True, check=True)
                scan_history(target, m, findings)
                gitleaks_scan(target, True, findings)
        except (TermsError, subprocess.CalledProcessError) as e:
            print(f"leakgate: history scan failed: {e.__class__.__name__}", file=sys.stderr)
            return 2
    if args.releases:
        if not os.path.isdir(args.releases):
            print("leakgate: releases directory missing", file=sys.stderr)
            return 2
        scan_tree(args.releases, m, findings, label="release:")
    if findings.items:
        findings.report()
        print(f"leakgate: {len(findings.items)} finding(s)", file=sys.stderr)
        return 1
    print("leakgate: clean")
    return 0


if __name__ == "__main__":
    sys.exit(main())
