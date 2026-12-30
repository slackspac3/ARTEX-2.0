import base64
import unittest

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
        evidence = audit.summarize(source, db, {"go.mod": "go.mod"})
        self.assertEqual(evidence["severity"]["HIGH"], 1)
        for missing in [{"go.mod": "go.mod", "web/package-lock.json": "npm"}, {}]:
            with self.assertRaises(ValueError):
                audit.summarize(source, db, missing | {"extra": "extra"})
        with self.assertRaises(ValueError):
            audit.summarize(source, {**db, "Results": []}, {"go.mod": "go.mod"})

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
