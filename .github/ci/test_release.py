import base64
import unittest
from pathlib import Path
import re

import audit
import manual
import sbom
from suite_metrics import coverage


class EvidenceTest(unittest.TestCase):
    def test_binary_fixture_log_only_exposes_final_coverage(self):
        log = [b"raw fixture\x00\xff\n", b"coverage: 0.0% of statements\n", b"PASS\n",
               b"coverage: 79.4% of statements in private/path\r\n"]
        self.assertEqual(coverage(log), "coverage: 79.4% of statements")
        for line in (b"missing", b"coverage: 101% of statements", b"coverage: 9% of statements\x00token"):
            with self.assertRaises(ValueError):
                coverage([line])

    def test_revision_specific_review(self):
        revision = "a" * 40
        issue = dict(state="closed", state_reason="completed", author_association="OWNER",
                     body="\n".join(["Revision " + revision, "Device | Phone", "Browser | Safari",
                                     "Screen Reader | VoiceOver", "Observations | Sign-in tested"] +
                                    ["- [x] " + name for name in manual.TASKS]))
        manual.validate(issue, revision)
        for override in ({"body": issue["body"].replace("[x]", "[ ]", 1)},
                         {"state": "open"}, {"pull_request": {}}, {"author_association": "NONE"},
                         {"body": issue["body"].replace(revision, "b" * 40)}):
            with self.assertRaises(ValueError):
                manual.validate({**issue, **override}, revision)

    def test_audit_fails_if_scanner_drops_a_manifest(self):
        source = {"Results": [{"Target": "go.mod", "Packages": [{}], "Vulnerabilities": [
            {"Severity": "HIGH", "PkgName": "unit", "InstalledVersion": "v1", "VulnerabilityID": "test"}]}]}
        db = {"Metadata": {"ImageID": "sha256:example"},
              "Results": [{"Class": "os-pkgs", "Target": "Debian", "Packages": [{}]}]}
        reports = dict.fromkeys(audit.BUILDS, db)
        evidence = audit.summarize(source, reports, {"go.mod": "go.mod"})
        self.assertEqual(evidence["packageOccurrences"], 4)
        self.assertEqual(evidence["severity"]["HIGH"], 1)
        for missing in [{"go.mod": "go.mod", "web/package-lock.json": "npm"}, {}]:
            with self.assertRaises(ValueError):
                audit.summarize(source, reports, missing | {"extra": "extra"})
        with self.assertRaises(ValueError):
            audit.summarize(source, {"managed": db}, {"go.mod": "go.mod"})
        for mode in audit.BUILDS:
            with self.assertRaises(ValueError):
                audit.summarize(source, {**reports, mode: {"Results": []}}, {"go.mod": "go.mod"})

    def test_database_alerts_retain_the_compose_source(self):
        row = dict(Class="os-pkgs", Target="Alpine", Packages=[{}])
        alert = dict(Severity="HIGH", PkgName="busybox", InstalledVersion="1.38.0-r9",
                     VulnerabilityID="CVE-2026-124747")
        db = dict(Metadata=dict(ImageID="test"), Results=[row])
        reports = dict.fromkeys(audit.BUILDS, db)
        reports["inline"] = dict(db, Results=[dict(row, Vulnerabilities=[alert])])
        evidence = audit.summarize({"Results": []}, reports, {})
        self.assertEqual(evidence["severity"]["HIGH"], 1)
        self.assertEqual(evidence["findings"][0]["target"], "docker-compose.ghcr.yml")

    def test_busybox_fails_closed(self):
        pinned = dict.fromkeys(audit.BUSYBOX, "1.38.0-r13")
        self.assertEqual(audit.patch_version(pinned), "1.38.0-r13")
        for version in ["1.38.0-r9", "1.38.0-r12", "1.37.0-r77", "1.38.0-r13extra"]:
            with self.assertRaises(ValueError):
                audit.patch_version(dict.fromkeys(audit.BUSYBOX, version))
        for package in pinned:
            with self.assertRaises(ValueError):
                audit.patch_version({**pinned, package: "1.38.0-r9"})

    def test_expected_database_image_and_inventory(self):
        digest = "sha256:" + "d" * 64
        packages = [dict(Name=name, Version="1") for name in (
            "busybox", "ssl_client", "busybox-binsh", "musl", "libuuid", "libxml2",
            "krb5-libs", "libncursesw", "alpine-release")]
        meta = dict(ImageID=digest, RepoTags=["test-db"], OS=dict(Family="alpine", Name="3.25.1"))
        report = dict(Metadata=meta, Results=[{"Class": "os-pkgs", "Packages": packages}])
        self.assertEqual(len(audit.validate_database(report, digest, "test-db")), len(packages))
        for change in [dict(ImageID="sha256:" + "a"*64), dict(RepoTags=[]),
                       dict(OS=dict(Family="debian", Name="13")), dict(OS=dict(meta["OS"], EOSL=True))]:
            with self.assertRaises(ValueError):
                audit.validate_database(dict(report, Metadata=dict(meta, **change)), digest, "test-db")
        packages.pop()
        with self.assertRaises(ValueError):
            audit.validate_database(report, digest, "test-db")

    def test_json_dependency_policy(self):
        pins = {}
        for file in ("requirements-bbot.lock", "requirements-bbot-meteorjson.lock"):
            for line in Path(file).read_text().replace("\\\n", " ").splitlines():
                if not line.strip() or line.startswith("#"):
                    continue
                self.assertRegex(line, r"^[\w.-]+==\S+(\s+--hash=sha256:[0-9a-f]{64})+$")
                name, version = line.split()[0].split("==")
                name = re.sub(r"[-_.]+", "-", name.lower())
                self.assertNotIn(name, pins)
                pins[name] = version
        self.assertNotIn("orjson", pins)
        self.assertEqual(pins["meteorjson"], "3.13.0")
        self.assertEqual(pins["meteorjson-orjson"], "0.1.0")
        dockerfile = Path("Dockerfile").read_text()
        self.assertIn("orjson<0", dockerfile)
        self.assertIn("export PIP_CONSTRAINT=", dockerfile)
        self.assertIn("assert orjson is meteorjson", dockerfile)
        self.assertNotIn("pip uninstall -y orjson", dockerfile)

    def test_dependency_hash_encoding(self):
        data = dict(binarySHA256="a" * 64, revision="b" * 40, linkedGoModules=[],
                    frontendLockIncludingOptionalBuildPackages=[dict(name="@sample/unit", version="1.2.3",
                        integrity="sha512-" + base64.b64encode(bytes(64)).decode(), optional=True)])
        component, = sbom.sbom(data)["components"]
        self.assertEqual(component["hashes"][0]["content"], "00" * 64)
        self.assertEqual(component["purl"], "pkg:npm/%40sample/unit@1.2.3")
        data["frontendLockIncludingOptionalBuildPackages"][0]["integrity"] = "sha512-AQ=="
        with self.assertRaises(ValueError):
            sbom.sbom(data)
