from contextlib import redirect_stderr, redirect_stdout
import io
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import installation_docs as docs


class InstallationDocsTest(unittest.TestCase):
    def test_unverified_cli_and_withdrawn_docker(self):
        status = docs.load_status()
        self.assertEqual(status["en"]["CLI"][1], "Unverified")
        self.assertEqual(status["en"]["Docker"][1], "Withdrawn")
        seen = set()
        for name, locale, full in docs.targets():
            with self.subTest(name=name):
                self.assertNotIn(name, seen)
                seen.add(name)
                generated = docs.block(status, name, locale, full)
                self.assertFalse(any(old in generated for old in docs.RETIRED))
                self.assertIn(status[locale]["scope"], generated)
                if full:
                    rows = [line.split("|")[1].strip() for line in generated.splitlines()
                            if line.startswith("| ")][2:]
                    self.assertEqual(rows, ["CLI", "Docker"])
        for pattern in ("README*.md", "INSTALL*.md"):
            self.assertTrue({p.name for p in docs.ROOT.glob(pattern)} <= seen)

    def test_only_evidence_uploads_are_allowed(self):
        workflow = (docs.ROOT / ".github/workflows/artex-ci.yml").read_text(encoding="utf-8")
        docs.check_evidence(workflow)
        for extra in (*docs.RETIRED, "- uses: actions/upload-artifact@v7"):
            with self.subTest(extra=extra), self.assertRaisesRegex(ValueError, "only the dependency audit"):
                docs.check_evidence(workflow + "\n" + extra)

    def test_invalid_markers_fail_before_editing(self):
        start, end = docs.BEGIN, docs.END
        for sample in ("", start, end, end + start, start + start + end, start + end + end):
            with self.subTest(sample=sample), self.assertRaises(ValueError):
                docs.replace_block(sample, "replacement", "fixture")

    def test_stale_text_is_rejected_then_safely_refreshed(self):
        with TemporaryDirectory() as tmp, redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()):
            root = Path(tmp).resolve()
            for rel in (docs.SOURCE, ".github/workflows/artex-ci.yml"):
                (root / rel).parent.mkdir(parents=True, exist_ok=True)
                (root / rel).write_bytes((docs.ROOT / rel).read_bytes())
            page = root / "INSTALL.md"
            original = f"Custom intro\r\n{docs.BEGIN}\r\nstale\r\n{docs.END}\r\nCustom ending\r\n".encode()
            page.write_bytes(original)
            with patch.object(docs, "ROOT", root), patch.object(docs, "targets", return_value=[
                    ("INSTALL.md", "en", True), ("README.md", "en", False)]):
                other = root / "README.md"
                other.write_text("missing marker")
                with self.assertRaisesRegex(ValueError, "restore exactly one"):
                    docs.sync(write=True)
                self.assertEqual(page.read_bytes(), original)
                other.write_text(docs.BEGIN + "\n" + docs.END)
                with self.assertRaisesRegex(ValueError, "--write"):
                    docs.sync()
                self.assertEqual(page.read_bytes(), original)
                docs.sync(write=True)
                fresh = page.read_bytes()
                self.assertTrue(fresh.startswith(b"Custom intro\r\n"))
                self.assertTrue(fresh.endswith(b"\r\nCustom ending\r\n"))
                self.assertNotIn(b"\n", fresh.replace(b"\r\n", b""))
                self.assertNotIn(b"stale", fresh)
                docs.sync()
                docs.sync(write=True)
                self.assertEqual(page.read_bytes(), fresh)
                (root / ".github/workflows/artex-ci.yml").write_text("name: something-else")
                with self.assertRaisesRegex(ValueError, "only the dependency audit"):
                    docs.sync()
