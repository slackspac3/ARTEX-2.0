"""Offline regression checks. All ZIPs contain synthetic, non-executable bytes."""
from contextlib import redirect_stdout
from hashlib import sha256
import importlib.util
import io
import json
from pathlib import Path
import stat
import tempfile
import unittest
import warnings
import zipfile

spec = importlib.util.spec_from_file_location("verify_ci_download",
    Path(__file__).resolve().parents[2] / "scripts/verify_ci_download.py")
checker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(checker)
REV = "a" * 40
BIN = "b" * 64
IMAGE = "sha256:" + "c" * 64
ARCHIVE = f"artex-reporting-{REV[:12]}-linux-amd64.tar.gz"


def encode(**data):
    return json.dumps(data).encode()


def files():
    return {
        ARCHIVE: b"fixture",
        "reporting-dependencies.json": encode(revision=REV, image=IMAGE, binarySHA256=BIN),
        "build-record.json": encode(revision=REV, image=IMAGE, executableSHA256=BIN,
                                    artifact=ARCHIVE, sha256=sha256(b"fixture").hexdigest()),
        "reporting.cdx.json": encode(bomFormat="CycloneDX", metadata={"component": {
            "name": "ARTEX 2.0 Reporting", "version": REV, "hashes": [{"alg": "SHA-256", "content": BIN}]}}),
        "coverage.json": encode(revision=REV), "index.html": b"sample", "coverage.md": b"sample",
        "advisories.json": encode(revision=REV),
    }


class DownloadTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name, "test.zip")

    def pack(self, entries, manifest=None, extra=None):
        if manifest is None:
            manifest = "".join(f"{sha256(data).hexdigest()}  {name}\n" for name, data in entries.items())
        with zipfile.ZipFile(self.path, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("SHA256SUMS", manifest)
            for name, data in entries.items():
                z.writestr(name, data)
            if extra is not None:
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore", UserWarning)
                    z.writestr(extra, "unexpected")
        return sha256(self.path.read_bytes()).hexdigest()

    def test_all_four_layouts_and_digest_formats(self):
        for kind, names in checker.layouts(REV).items():
            with self.subTest(kind=kind):
                digest = self.pack({name: files()[name] for name in names})
                for expected in (digest, "sha256:" + digest, digest.upper()):
                    self.assertEqual(checker.verify(self.path, REV, expected, kind), kind)
                self.assertEqual(list(self.path.parent.iterdir()), [self.path])

    def test_wrong_source_and_manifest(self):
        audit = {"advisories.json": encode(revision=REV)}
        digest = self.pack(audit)
        for revision, expected, kind in ((REV, "0" * 64, None), ("d" * 40, digest, None),
                                         (REV, digest, "testing-coverage")):
            with self.assertRaises(ValueError):
                checker.verify(self.path, revision, expected, kind)
        for manifest in ("", "0" * 64 + "  advisories.json\n", "0" * 64 + "  ../escape\n"):
            with self.assertRaises(ValueError):
                checker.verify(self.path, REV, self.pack(audit, manifest))

    def test_duplicate_path_link_and_unexpected_member(self):
        audit = {"advisories.json": encode(revision=REV)}
        for extra in ("advisories.json", "../sensitive", "sub/note", "sidecar.exe", "a\\b"):
            with self.assertRaises(ValueError):
                checker.verify(self.path, REV, self.pack(audit, extra=extra))
        link = zipfile.ZipInfo("advisories.json")
        link.external_attr = (stat.S_IFLNK | 0o777) << 16
        with self.assertRaisesRegex(ValueError, "plain"):
            checker.verify(self.path, REV, self.pack({}, manifest="invalid", extra=link))

    def test_reject_oversize_and_duplicate_metadata(self):
        for data in (b"x" * (2 * checker.MIB + 1),
                     b'{"revision":"untrusted","revision":"' + REV.encode() + b'"}'):
            digest = self.pack({"advisories.json": data})
            with self.assertRaises(ValueError):
                checker.verify(self.path, REV, digest)

    def test_rehashed_inconsistent_reporting_metadata(self):
        for name, key, value in (("build-record.json", "sha256", "0" * 64),
                                 ("reporting-dependencies.json", "image", "sha256:" + "e" * 64),
                                 ("reporting.cdx.json", "bomFormat", "invalid")):
            entries = {n: files()[n] for n in checker.layouts(REV)["verified-reporting"]}
            entries[name] = encode(**{**json.loads(entries[name]), key: value})
            with self.assertRaises(ValueError):
                checker.verify(self.path, REV, self.pack(entries))

    def test_corruption_redacts_inputs(self):
        self.path.write_bytes(b"confidential test data")
        capture = io.StringIO()
        with redirect_stdout(capture):
            result = checker.main([str(self.path), "--revision", REV, "--sha256",
                                   sha256(self.path.read_bytes()).hexdigest()])
        self.assertEqual(result, 1)
        self.assertNotIn("confidential", capture.getvalue())
        self.assertNotIn(str(self.path), capture.getvalue())
