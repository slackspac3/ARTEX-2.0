"""Only synthetic metadata and disposable fixtures. Never inspect the checkout."""
from contextlib import redirect_stdout
import importlib.util
import io
import os
from pathlib import Path
import stat
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch


script = Path(__file__).resolve().parents[2] / "scripts/check_private_files.py"
spec = importlib.util.spec_from_file_location("check_private_files", script)
check = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check)


def run(path):
    captured = io.StringIO()
    with redirect_stdout(captured):
        status = check.main([str(path)])
    return status, captured.getvalue()


class PrivateFilesTest(unittest.TestCase):
    def test_modes_types_and_link_counts(self):
        for mode in (0o400, 0o600, 0o000, 0o200, 0o601, 0o640, 0o700, 0o4600):
            info = SimpleNamespace(st_mode=stat.S_IFREG | mode, st_nlink=1)
            self.assertEqual(check.file_issue(info) is None, mode in (0o400, 0o600))
        for kind, links in ((stat.S_IFLNK, 1), (stat.S_IFDIR, 1), (stat.S_IFIFO, 1),
                            (stat.S_IFSOCK, 1), (stat.S_IFREG, 2)):
            self.assertIsNotNone(check.file_issue(SimpleNamespace(st_mode=kind | 0o600, st_nlink=links)))

    def test_unsupported_platform_cannot_pass(self):
        with patch.object(check, "SUPPORTED", False), patch.object(check, "directory_handle") as opening:
            code, text = run("private-identifier")
        opening.assert_not_called()
        self.assertEqual(code, 2)
        self.assertIn("ACLs", text)
        self.assertNotIn("private-identifier", text)

    def test_unavailable_metadata_overrides_other_results(self):
        def metadata(name, *, dir_fd, follow_symlinks):
            self.assertEqual(dir_fd, 73)
            self.assertFalse(follow_symlinks)
            if name == "jwt.key":
                raise PermissionError("sensitive location")
            if name == "setup.token":
                return SimpleNamespace(st_mode=stat.S_IFREG | 0o644, st_nlink=1)
            raise FileNotFoundError()

        captured = io.StringIO()
        with redirect_stdout(captured), patch.object(os, "stat", side_effect=metadata), \
                patch.object(os, "fstat", return_value=SimpleNamespace(st_mode=stat.S_IFDIR | 0o700)):
            self.assertEqual(check.review(73), 2)
        self.assertIn("REVIEW setup.token", captured.getvalue())
        self.assertIn("INCOMPLETE jwt.key", captured.getvalue())
        self.assertNotIn("sensitive location", captured.getvalue())


@unittest.skipUnless(check.SUPPORTED, "Real POSIX modes are exercised by the Linux CI job")
class PrivateFilesPosixTest(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.directory = self.root / "private-identifier"
        self.directory.mkdir(mode=0o700)

    def test_direct_files_only_no_contents_or_changes(self):
        nested = self.directory / "nested"
        nested.mkdir()
        (nested / "setup.token").touch()
        (self.directory / ".env.example").touch()
        self.assertEqual(run(self.directory)[0], 2)
        self.assertEqual(run(self.root / "absent")[0], 2)
        self.assertEqual(run("")[0], 2)
        secret = self.directory / "database_password"
        secret.write_text("synthetic-value")
        secret.chmod(0o400)
        before = secret.stat()
        with patch("builtins.open", side_effect=AssertionError("unexpected file read")), \
                patch("io.open", side_effect=AssertionError("unexpected file read")):
            code, text = run(self.directory)
        self.assertEqual(code, 0)
        self.assertIn("PASS database_password", text)
        self.assertIn("ABSENT setup.token", text)
        self.assertNotIn("synthetic-value", text)
        self.assertNotIn("private-identifier", text)
        self.assertEqual(before, secret.stat())

    def test_directory_and_file_permissions(self):
        secret = self.directory / ".env"
        secret.touch()
        secret.chmod(0o600)
        self.directory.chmod(0o755)
        self.assertEqual(run(self.directory)[0], 1)
        self.directory.chmod(0o700)
        self.assertEqual(run(self.directory)[0], 0)
        secret.chmod(0o640)
        self.assertEqual(run(self.directory)[0], 1)

    def test_symlinks_hard_links_and_special_files(self):
        target = self.root / "fixture"
        target.touch(mode=0o600)
        (self.directory / "jwt.key").symlink_to(target)
        (self.directory / "setup.token").symlink_to("missing")
        os.link(target, self.directory / "secret.key")
        os.mkfifo(self.directory / "database_password")
        code, text = run(self.directory)
        self.assertEqual(code, 1)
        for name in ("jwt.key", "setup.token", "secret.key", "database_password"):
            self.assertIn("REVIEW " + name, text)
        alias = self.root / "alias"
        alias.symlink_to(self.directory)
        self.assertEqual(run(alias)[0], 1)
        child = self.directory / "child"
        child.mkdir(mode=0o700)
        (child / "jwt.key").touch(mode=0o600)
        self.assertEqual(run(child)[0], 0)
        self.assertEqual(run(alias / "child")[0], 1)
