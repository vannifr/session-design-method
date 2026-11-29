import os
import subprocess
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GATE = os.path.join(ROOT, "scripts", "leakgate.py")
EXPORT = os.path.join(ROOT, "scripts", "export.sh")
PLANT = "zqxplantedterm"
TERMS = "# class: planted\n" + PLANT + "\n# class: pattern\nre:\\bQ\\d{4}\\b\n"


def clean_env(**extra):
    env = {k: v for k, v in os.environ.items() if k != "LEAKGATE_TERMS"}
    env.update(extra)
    return env


def git(cwd, *args):
    subprocess.run(["git", "-C", cwd, "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", *args], check=True, capture_output=True)


def run_gate(args, terms=None, env_terms=True):
    env = clean_env()
    if terms is not None and env_terms:
        env["LEAKGATE_TERMS"] = terms
    return subprocess.run(["python3", "-I", GATE, *args], capture_output=True, text=True, env=env)


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dir = self.tmp.name
        self.terms = os.path.join(self.dir, "terms.txt")
        with open(self.terms, "w") as fh:
            fh.write(TERMS)
        self.repo = os.path.join(self.dir, "repo")
        os.mkdir(self.repo)
        git(self.repo, "init", "-q", "-b", "main")
        self.write("README.md", "clean text\n")
        self.write("LICENSE", "MIT-style clean license\n")
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-q", "-m", "init")

    def write(self, rel, text):
        path = os.path.join(self.repo, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w") as fh:
            fh.write(text)


class TermsRequired(Base):
    def test_termenlijst_verplicht_unset(self):
        r = run_gate(["--history", self.repo])
        self.assertEqual(r.returncode, 2)

    def test_termenlijst_verplicht_missing_file(self):
        r = run_gate(["--history", self.repo], terms=os.path.join(self.dir, "nope.txt"))
        self.assertEqual(r.returncode, 2)

    def test_termenlijst_verplicht_empty_file(self):
        empty = os.path.join(self.dir, "empty.txt")
        open(empty, "w").close()
        r = run_gate([self.repo], terms=empty)
        self.assertEqual(r.returncode, 2)


class GateBehaviour(Base):
    def test_clean_repo_history_exit_0(self):
        r = run_gate(["--history", self.repo], terms=self.terms)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_must_fail_worktree(self):
        self.write("docs/note.md", "line one\nsee " + PLANT + " here\n")
        r = run_gate([self.repo], terms=self.terms)
        self.assertEqual(r.returncode, 1)
        self.assertIn("docs/note.md:2", r.stdout)
        self.assertIn("class=planted", r.stdout)

    def test_must_fail_old_commit(self):
        self.write("old.txt", "x\n" + PLANT + "\n")
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-q", "-m", "plant")
        os.remove(os.path.join(self.repo, "old.txt"))
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-q", "-m", "remove")
        self.assertEqual(run_gate([self.repo], terms=self.terms).returncode, 0)
        r = run_gate(["--history", self.repo], terms=self.terms)
        self.assertEqual(r.returncode, 1)
        self.assertIn("old.txt:2", r.stdout)

    def test_must_fail_license(self):
        self.write("LICENSE", "Copyright " + PLANT + "\n")
        r = run_gate([self.repo], terms=self.terms)
        self.assertEqual(r.returncode, 1)
        self.assertIn("LICENSE", r.stdout)

    def test_must_fail_commit_message(self):
        git(self.repo, "commit", "-q", "--allow-empty", "-m", "msg " + PLANT)
        r = run_gate(["--history", self.repo], terms=self.terms)
        self.assertEqual(r.returncode, 1)

    def test_must_fail_tag(self):
        git(self.repo, "tag", "-a", "v0", "-m", "tag " + PLANT)
        r = run_gate(["--history", self.repo], terms=self.terms)
        self.assertEqual(r.returncode, 1)
        self.assertIn("refs/tags/v0", r.stdout)

    def test_must_fail_regex_term(self):
        self.write("a.txt", "id Q1234 here\n")
        self.assertEqual(run_gate([self.repo], terms=self.terms).returncode, 1)

    def test_must_fail_release_asset(self):
        assets = os.path.join(self.dir, "assets")
        os.mkdir(assets)
        with open(os.path.join(assets, "notes.txt"), "w") as fh:
            fh.write(PLANT)
        r = run_gate(["--releases", assets, self.repo], terms=self.terms)
        self.assertEqual(r.returncode, 1)

    def test_must_fail_token(self):
        self.write("t.txt", "k = ghp_" + "Q7vK2mX9aB4nR8tL1cZ6wE3yU5hJ0dFgS2pA" + "\n")
        self.assertEqual(run_gate([self.repo], terms=self.terms).returncode, 1)

    def test_leakgate_lekt_niet(self):
        self.write("docs/note.md", PLANT + " and Q1234\n")
        r = run_gate([self.repo], terms=self.terms)
        self.assertEqual(r.returncode, 1)
        combined = (r.stdout + r.stderr).lower()
        self.assertNotIn(PLANT, combined)
        self.assertNotIn("q1234", combined)


class Hardening(Base):
    def gate_fail(self, *extra, history=False):
        args = (["--history"] if history else []) + list(extra) + [self.repo]
        r = run_gate(args, terms=self.terms)
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertNotIn(PLANT, (r.stdout + r.stderr).lower())
        return r

    def write_bytes(self, rel, data):
        path = os.path.join(self.repo, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as fh:
            fh.write(data)

    def test_fullwidth(self):
        self.write("f.txt", "x " + PLANT.translate({ord(c): ord(c) + 0xFEE0 for c in PLANT}) + "\n")
        self.gate_fail()

    def test_zero_width(self):
        self.write("z.txt", PLANT[:4] + "​" + PLANT[4:8] + "⁠" + PLANT[8:] + "\n")
        self.gate_fail()

    def test_casefold(self):
        self.write("c.txt", PLANT.upper() + "\n")
        self.gate_fail()

    def test_utf16_bom(self):
        self.write_bytes("u16.txt", ("a " + PLANT + "\n").encode("utf-16"))
        self.gate_fail()

    def test_utf16_no_bom(self):
        self.write_bytes("u16le.txt", ("a " + PLANT + "\n").encode("utf-16-le"))
        self.gate_fail()

    def test_term_over_two_lines(self):
        self.write("split.txt", PLANT[:6] + "\n" + PLANT[6:] + "\n")
        self.gate_fail()

    def test_zip_in_worktree(self):
        import zipfile
        with zipfile.ZipFile(os.path.join(self.repo, "data.bin"), "w") as z:
            z.writestr("inner.txt", "x " + PLANT)
        self.gate_fail()

    def test_gzip_in_worktree(self):
        import gzip
        with gzip.open(os.path.join(self.repo, "blob.dat"), "wb") as fh:
            fh.write(("x " + PLANT).encode())
        self.gate_fail()

    def test_targz_in_worktree(self):
        import io
        import tarfile
        buf = io.BytesIO()
        with tarfile.open(fileobj=buf, mode="w:gz") as t:
            payload = PLANT.encode()
            info = tarfile.TarInfo("deep/inner.txt")
            info.size = len(payload)
            t.addfile(info, io.BytesIO(payload))
        self.write_bytes("pack.tgz", buf.getvalue())
        self.gate_fail()

    def test_whl(self):
        import zipfile
        with zipfile.ZipFile(os.path.join(self.repo, "pkg-1-py3-none-any.whl"), "w") as z:
            z.writestr("pkg/meta.txt", PLANT)
        self.gate_fail()

    def test_zip_member_name(self):
        import zipfile
        with zipfile.ZipFile(os.path.join(self.repo, "n.zip"), "w") as z:
            z.writestr(PLANT + ".txt", "clean")
        self.gate_fail()

    def test_release_archive_any_extension(self):
        import zipfile
        assets = os.path.join(self.dir, "assets")
        os.mkdir(assets)
        with zipfile.ZipFile(os.path.join(assets, "asset.dat"), "w") as z:
            z.writestr("x.txt", PLANT)
        r = run_gate(["--releases", assets, self.repo], terms=self.terms)
        self.assertEqual(r.returncode, 1)

    def test_symlink_target(self):
        os.symlink("../" + PLANT + "/target", os.path.join(self.repo, "link"))
        self.gate_fail()

    def test_binary_blob_in_old_commit(self):
        self.write_bytes("bin/blob.dat", b"\x00\x01\x02" + PLANT.encode() + b"\x00\xff")
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-q", "-m", "add blob")
        os.remove(os.path.join(self.repo, "bin", "blob.dat"))
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-q", "-m", "drop blob")
        self.assertEqual(run_gate([self.repo], terms=self.terms).returncode, 0)
        self.gate_fail(history=True)

    def test_utf16_blob_in_old_commit(self):
        self.write_bytes("old16.txt", PLANT.encode("utf-16-le"))
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-q", "-m", "add16")
        os.remove(os.path.join(self.repo, "old16.txt"))
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-q", "-m", "drop16")
        self.gate_fail(history=True)

    def test_filename_not_echoed(self):
        self.write("docs/" + PLANT + "-notes.md", "clean\n")
        r = self.gate_fail()
        self.assertIn("<redacted>", r.stdout)
        self.assertIn("docs/", r.stdout)
        self.assertIn("class=planted", r.stdout)

    def test_old_filename_not_echoed(self):
        self.write(PLANT + ".md", "clean\n")
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-q", "-m", "named")
        git(self.repo, "rm", "-q", PLANT + ".md")
        git(self.repo, "commit", "-q", "-m", "unnamed")
        r = self.gate_fail(history=True)
        self.assertIn("<redacted>", r.stdout)

    def test_tag_and_branch_names_not_echoed(self):
        git(self.repo, "tag", PLANT + "-tag")
        git(self.repo, "branch", PLANT + "-branch")
        r = self.gate_fail(history=True)
        self.assertIn("<redacted>", r.stdout)

    def test_pycache_directory_scanned(self):
        self.write("__pycache__/notes.txt", PLANT + "\n")
        self.gate_fail()

    def test_untracked_pyc_skipped_tracked_pyc_scanned(self):
        self.write_bytes("pkg/mod.pyc", PLANT.encode())
        self.assertEqual(run_gate([self.repo], terms=self.terms).returncode, 0)
        git(self.repo, "add", "-f", "pkg/mod.pyc")
        git(self.repo, "commit", "-q", "-m", "pyc")
        self.gate_fail()

    def test_submodule_forbidden(self):
        self.write(".gitmodules", '[submodule "x"]\n\tpath = x\n\turl = https://example.invalid/x.git\n')
        r = run_gate([self.repo], terms=self.terms)
        self.assertEqual(r.returncode, 1)
        self.assertIn("class=submodule", r.stdout)

    def test_author_field_scanned(self):
        subprocess.run(["git", "-C", self.repo, "-c", "user.name=" + PLANT, "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", "commit", "-q", "--allow-empty", "-m", "authored"], check=True, capture_output=True)
        self.gate_fail(history=True)

    def test_git_note_scanned(self):
        git(self.repo, "notes", "add", "-m", "note " + PLANT)
        self.gate_fail(history=True)


class RepoMode(Base):
    def setUp(self):
        super().setUp()
        self.write(".gitignore", "node_modules/\nignored.txt\n")
        git(self.repo, "add", ".gitignore")
        git(self.repo, "commit", "-q", "-m", "ignore")

    def test_ignored_file_not_scanned(self):
        self.write("node_modules/dep/index.js", PLANT + " Q1234\n")
        self.write("ignored.txt", PLANT + "\n")
        r = run_gate(["--history", self.repo], terms=self.terms)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_untracked_not_ignored_scanned(self):
        self.write("new/untracked.txt", PLANT + "\n")
        r = run_gate([self.repo], terms=self.terms)
        self.assertEqual(r.returncode, 1)
        self.assertNotIn(PLANT, (r.stdout + r.stderr).lower())

    def test_symlink_to_ignored_file_fails(self):
        self.write("ignored.txt", "clean\n")
        os.symlink("../ignored.txt", os.path.join(self.repo, "docs-link"))
        os.symlink("ignored.txt", os.path.join(self.repo, "link-to-ignored"))
        git(self.repo, "add", "link-to-ignored")
        git(self.repo, "commit", "-q", "-m", "link")
        r = run_gate([self.repo], terms=self.terms)
        self.assertEqual(r.returncode, 1)
        self.assertIn("class=symlink-ignored-target", r.stdout)

    def test_symlink_outside_root_fails(self):
        os.symlink(self.terms, os.path.join(self.repo, "outside"))
        r = run_gate([self.repo], terms=self.terms)
        self.assertEqual(r.returncode, 1)
        self.assertIn("class=symlink-outside", r.stdout)

    def test_non_git_directory_scans_everything(self):
        plain = os.path.join(self.dir, "plain")
        os.makedirs(os.path.join(plain, "node_modules"))
        with open(os.path.join(plain, "node_modules", "x.txt"), "w") as fh:
            fh.write(PLANT)
        self.assertEqual(run_gate([plain], terms=self.terms).returncode, 1)

    def test_ci_gate_npm_ci_independent_of_node_modules(self):
        import shutil
        if not shutil.which("npm") or not os.path.isfile(os.path.join(ROOT, "package-lock.json")):
            self.skipTest("npm or lockfile missing")
        subprocess.run(["npm", "ci", "--ignore-scripts", "--no-audit", "--no-fund"], cwd=ROOT, check=True, capture_output=True)
        self.assertTrue(os.path.isdir(os.path.join(ROOT, "node_modules")))
        ignored = subprocess.run(["git", "-C", ROOT, "check-ignore", "-q", "node_modules"])
        self.assertEqual(ignored.returncode, 0)
        dep_terms = os.path.join(self.dir, "dep-terms.txt")
        with open(dep_terms, "w") as fh:
            fh.write("Evge" + "ny Pober\n")
        found = subprocess.run(["grep", "-rl", "Evge" + "ny Pober", os.path.join(ROOT, "node_modules")], capture_output=True)
        self.assertEqual(found.returncode, 0)
        self.assertEqual(run_gate([ROOT], terms=dep_terms).returncode, 0)
        self.assertEqual(run_gate([os.path.join(ROOT, "node_modules")], terms=dep_terms).returncode, 1)


class ReservedEmail(Base):
    def setUp(self):
        super().setUp()
        with open(self.terms, "w") as fh:
            fh.write(TERMS + "# class: email\nre:[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\n")

    def gate(self, *args):
        return run_gate(list(args), terms=self.terms)

    def test_reserved_domains_pass(self):
        for dom in ("example.com", "example.net", "example.org", "x.example", "a.example.invalid", "foo.invalid", "bar.test", "h.localhost", "Mail.EXAMPLE.COM"):
            self.write("a.txt", "mail fake@" + dom + " here\n")
            r = self.gate(self.repo)
            self.assertEqual(r.returncode, 0, dom + r.stdout)

    def test_real_domains_fail(self):
        for dom in ("gmail.com", "example.com.evil.io", "notexample.com", "myexample.org", "test.com", "invalid.com", "acme.be"):
            self.write("a.txt", "mail fake@" + dom + " here\n")
            r = self.gate(self.repo)
            self.assertEqual(r.returncode, 1, dom)
            self.assertIn("class=email", r.stdout)
            self.assertNotIn(dom, r.stdout + r.stderr)

    def test_history_real_domain_fails_reserved_passes(self):
        self.write("a.txt", "fake@example.invalid\n")
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-q", "-m", "fake")
        self.write("b.txt", "person" + chr(64) + "gmail.com\n")
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-q", "-m", "real")
        git(self.repo, "rm", "-q", "b.txt")
        git(self.repo, "commit", "-q", "-m", "drop")
        r = self.gate("--history", self.repo)
        self.assertEqual(r.returncode, 1)
        self.assertIn("class=email", r.stdout)
        git(self.repo, "reset", "-q", "--hard", "HEAD~2")
        git(self.repo, "reflog", "expire", "--expire=now", "--all")
        git(self.repo, "gc", "-q", "--prune=now")
        self.assertEqual(self.gate("--history", self.repo).returncode, 0)

    def test_other_classes_not_weakened(self):
        self.write("a.txt", PLANT + "@example.invalid\n")
        self.assertEqual(self.gate(self.repo).returncode, 1)
        self.write("a.txt", "Q1234@example.com\n")
        self.assertEqual(self.gate(self.repo).returncode, 1)


class AllowLiterals(Base):
    def setUp(self):
        super().setUp()
        with open(self.terms, "w") as fh:
            fh.write(TERMS + "# class: email\nre:[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}\n")
        self.local = "maria" + chr(64) + "mail-provider.example.nl"
        self.other = "peter" + chr(64) + "mail-provider.example.nl"
        self.allow = os.path.join(self.dir, "allow.txt")
        self.set_allow(self.local + "\tfixture for a must-fail case\n")

    def set_allow(self, text):
        with open(self.allow, "w") as fh:
            fh.write(text)

    def gate(self, *args):
        env = clean_env(LEAKGATE_TERMS=self.terms, LEAKGATE_ALLOW=self.allow)
        return subprocess.run(["python3", "-I", GATE, *args], capture_output=True, text=True, env=env)

    def test_listed_address_passes_other_localpart_fails(self):
        self.write("a.txt", self.local + "\n")
        self.assertEqual(self.gate(self.repo).returncode, 0)
        self.write("a.txt", self.other + "\n")
        r = self.gate(self.repo)
        self.assertEqual(r.returncode, 1)
        self.assertIn("class=email", r.stdout)

    def test_history_listed_passes_other_fails(self):
        self.write("a.txt", self.local + "\n")
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-q", "-m", "x")
        git(self.repo, "rm", "-q", "a.txt")
        git(self.repo, "commit", "-q", "-m", "y")
        self.assertEqual(self.gate("--history", self.repo).returncode, 0)
        self.set_allow("someone" + chr(64) + "mail-provider.example.nl\tother\n")
        self.assertEqual(self.gate("--history", self.repo).returncode, 1)

    def test_wildcard_or_malformed_lines_exit_2(self):
        for bad in ("*" + chr(64) + "mail-provider.example.nl\treason\n", "maria" + chr(64) + "*.example.nl\treason\n", self.local + "\n", self.local + "\t \n", "mail-provider.example.nl\treason\n"):
            self.set_allow(bad)
            r = self.gate(self.repo)
            self.assertEqual(r.returncode, 2, bad)

    def test_allow_does_not_apply_to_other_classes(self):
        self.write("a.txt", PLANT + " " + self.local + "\n")
        r = self.gate(self.repo)
        self.assertEqual(r.returncode, 1)
        self.assertNotIn("class=email", r.stdout)

    def test_fresh_clone_ignores_reflog_artifact(self):
        self.write("a.txt", self.other + "\n")
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-q", "-m", "leak")
        git(self.repo, "reset", "-q", "--hard", "HEAD~1")
        self.assertEqual(self.gate("--history", self.repo).returncode, 1)
        r = self.gate("--history", "--fresh-clone", self.repo)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_fresh_clone_finds_leak_in_branch_and_tag(self):
        git(self.repo, "checkout", "-q", "-b", "side")
        self.write("a.txt", self.other + "\n")
        git(self.repo, "add", "-A")
        git(self.repo, "commit", "-q", "-m", "leak")
        git(self.repo, "tag", "v9")
        git(self.repo, "checkout", "-q", "main")
        r = self.gate("--history", "--fresh-clone", self.repo)
        self.assertEqual(r.returncode, 1)

    def test_fresh_clone_requires_history(self):
        self.assertEqual(self.gate("--fresh-clone", self.repo).returncode, 2)


class ExportTests(Base):
    def make_src(self, extra=None):
        self.src = os.path.join(self.dir, "src")
        for rel, text in {"a/one.js": "one\n", "a/two.md": "two\n", "secret/not-listed.md": "private\n"}.items():
            p = os.path.join(self.src, rel)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, "w") as fh:
                fh.write(text)
        for rel, text in (extra or {}).items():
            with open(os.path.join(self.src, rel), "w") as fh:
                fh.write(text)

    def allowlist(self, text):
        path = os.path.join(self.dir, "allow.txt")
        with open(path, "w") as fh:
            fh.write(text)
        return path

    def run_export(self, allow, with_terms=True):
        self.out = os.path.join(self.dir, "out")
        env = clean_env(EXPORT_OUT=self.out)
        if with_terms:
            env["LEAKGATE_TERMS"] = self.terms
        return subprocess.run(["sh", EXPORT, self.src, allow], capture_output=True, text=True, env=env)

    GOOD = "min 2\nrequire a/one.js\nsource a/one.js\nsource a/two.md\n"

    def listing(self):
        found = []
        for dp, dn, fn in os.walk(self.out):
            dn[:] = [d for d in dn if d != ".git"]
            for f in fn:
                found.append(os.path.relpath(os.path.join(dp, f), self.out))
        return sorted(found)

    def test_export_allowlist_only(self):
        self.make_src()
        r = self.run_export(self.allowlist(self.GOOD))
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self.listing(), ["a/one.js", "a/two.md"])

    def test_export_nieuwe_historie(self):
        self.make_src()
        self.assertEqual(self.run_export(self.allowlist(self.GOOD)).returncode, 0)
        count = subprocess.run(["git", "-C", self.out, "rev-list", "--count", "--all"], capture_output=True, text=True).stdout.strip()
        self.assertEqual(count, "1")
        self.assertEqual(run_gate(["--history", self.out], terms=self.terms).returncode, 0)

    def test_export_fails_on_empty_allowlist(self):
        self.make_src()
        self.assertNotEqual(self.run_export(self.allowlist("min 0\nrequire a/one.js\n")).returncode, 0)

    def test_export_fails_below_minimum(self):
        self.make_src()
        self.assertNotEqual(self.run_export(self.allowlist("min 3\nrequire a/one.js\nsource a/one.js\nsource a/two.md\n")).returncode, 0)

    def test_export_fails_on_missing_listed_file(self):
        self.make_src()
        self.assertNotEqual(self.run_export(self.allowlist("min 1\nrequire a/one.js\nsource a/one.js\nsource a/gone.md\n")).returncode, 0)

    def test_export_fails_on_missing_required(self):
        self.make_src()
        self.assertNotEqual(self.run_export(self.allowlist("min 1\nrequire a/other.js\nsource a/one.js\n")).returncode, 0)

    def test_export_fails_when_leakgate_finds_term(self):
        self.make_src({"a/two.md": "has " + PLANT + "\n"})
        r = self.run_export(self.allowlist(self.GOOD))
        self.assertEqual(r.returncode, 1)
        self.assertFalse(os.path.exists(self.out))

    def test_export_fails_without_terms(self):
        self.make_src()
        r = self.run_export(self.allowlist(self.GOOD), with_terms=False)
        self.assertEqual(r.returncode, 2)


if __name__ == "__main__":
    unittest.main()
