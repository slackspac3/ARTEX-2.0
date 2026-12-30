import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from dashboard import BASELINE, CHECKS, GAPS, RELEASE, METRICS, OPTIONAL, collect, render, verify


def successful():
    results = {name: {"result": "success"} for name in {**CHECKS, **BASELINE, **RELEASE}
               if name not in ("admin", "backup", "sbom")}
    for job, names in METRICS.items():
        results[job]["outputs"] = {name: "0" if name in ("load_errors", "critical", "high") else "12" for name in names}
    results["audit"]["outputs"].update(db_builds="3", busybox="1.38.0-r13")
    results["guides"]["outputs"] = {"private_files": "success", "build_privacy": "success"}
    results["release_check"]["outputs"] = {"archive_check": "success"}
    results["manual"] = {"result": "success", "outputs": {"issue": "33"}}
    for job in ("provenance", "live_ai", "live_delivery"):
        results[job] = {"result": "success"}
    return results


class DashboardTest(unittest.TestCase):
    def setUp(self):
        self.results = successful()

    def data(self):
        return collect(self.results, "example/project", "a" * 40, "123", "1")

    def test_all_green_retains_limits(self):
        report = self.data()
        self.assertEqual(report["result"], "Passed")
        self.assertEqual(len(CHECKS), 10)
        self.assertEqual(sum(row["state"] == "Untested" for row in report["rows"]), len(GAPS))

    def test_missing_cancelled_or_skipped_cannot_pass(self):
        for name in set(self.results) - {v[0] for v in OPTIONAL.values()}:
            original = self.results[name]
            for status in ("failure", "skipped", "cancelled", "unknown", None):
                self.results[name] = {"result": status}
                self.assertEqual(self.data()["result"], "Needs Review")
            self.results[name] = original
        del self.results["database"]
        self.assertEqual(self.data()["result"], "Needs Review")

    def test_artifacts_and_output_filter(self):
        self.results["performance"]["outputs"] = {
            "summary_p95_us": "2200", "summary_max_us": "3120",
            "report_max_us": "<script>secret</script>", "token": "secret",
        }
        self.results["release_check"]["result"] = "skipped"
        with TemporaryDirectory() as folder:
            dest = Path(folder)
            render(self.data(), dest)
            files = (dest / "SHA256SUMS").read_text().splitlines()
            self.assertEqual(len(files), 3)
            for line in files:
                checksum, name = line.split("  ")
                payload = (dest / name).read_bytes()
                self.assertEqual(hashlib.sha256(payload).hexdigest(), checksum)
                self.assertNotIn(b"secret", payload)
            self.assertIn("2.20 ms", (dest / "index.html").read_text(encoding="utf-8"))
            status = Path(__file__).resolve().parents[2] / "docs/installation-status.json"
            scope = json.loads(status.read_bytes())["en"]["scope"]
            for name in ("index.html", "coverage.md"):
                self.assertIn(scope, (dest / name).read_text(encoding="utf-8"))
            self.assertEqual(json.loads((dest / "coverage.json").read_bytes())["result"], "Needs Review")

    def test_no_inferred_live_or_manual_success(self):
        for job, _, _ in OPTIONAL.values():
            self.results[job] = {"result": "skipped"}
        data = self.data()
        self.assertEqual(len(RELEASE), 15)
        self.assertEqual(data["result"], "Passed")
        self.assertEqual(data["readiness"], "Review Required")
        states = {row["id"]: row["state"] for row in data["rows"]}
        self.assertEqual(states["devices"], "Manual Review")
        for k in ("ai", "delivery", "sbom"):
            self.assertEqual(states[k], "Partial")
        for job, _, _ in OPTIONAL.values():
            required = collect(self.results, "example/project", "a"*40, "123", "1", [job])
            self.assertEqual(required["failedJobs"], [job])
        self.results["live_ai"] = {"result": "failure"}
        self.assertEqual(self.data()["result"], "Needs Review")

    def test_patch_evidence_requires_all_builds_and_the_minimum_version(self):
        self.assertEqual(self.data()["databasePatch"], {"builds": 3, "version": "1.38.0-r13"})
        for field, bad in [("db_builds", "2"), ("busybox", "1.38.0-r9"), ("busybox", "<script>")]:
            self.results = successful()
            self.results["audit"]["outputs"][field] = bad
            self.assertIsNone(self.data()["databasePatch"])
            self.assertIn("audit", self.data()["failedJobs"])

    def test_review_and_missing_metrics(self):
        self.results["audit"]["outputs"]["high"] = "2"
        self.assertEqual(self.data()["readiness"], "Review Required")
        self.results["database"]["outputs"]["server_pct"] = "103"
        self.results["manual"]["outputs"]["issue"] = "<script>"
        self.assertEqual(self.data()["failedJobs"], ["database", "manual"])
        self.results["load"]["outputs"]["load_errors"] = "1"
        self.assertIn("load", self.data()["failedJobs"])

    def test_installation_evidence_cannot_stand_in_for_full_installs(self):
        report = self.data()
        self.assertEqual(list(report["installationChecks"].values()), ["Passed"] * 3)
        gaps = {r["id"] for r in report["rows"] if r["state"] == "Untested"}
        self.assertTrue({"cli_runtime", "docker_runtime"} <= gaps)
        for key, job, raw, expected in (("build_privacy", "guides", "failure", "Failed"),
                                        ("private_files", "guides", "<script>", "Missing"),
                                        ("archive_check", "release_check", None, "Missing")):
            self.results = successful()
            self.results[job]["outputs"][key] = raw
            report = self.data()
            self.assertEqual(report["installationChecks"][key], expected)
            self.assertIn(job, report["failedJobs"])
            self.assertEqual(report["readiness"], "Checks Incomplete")

    def test_failed_or_editable_data(self):
        with TemporaryDirectory() as folder:
            dest = Path(folder)
            render(self.data(), dest)
            verify(dest)
            (dest / "index.html").write_text("Passed")
            with self.assertRaises(ValueError):
                verify(dest)

    def test_run_metadata_validation(self):
        with self.assertRaises(ValueError):
            collect({}, "user/repo", "<script>", "1", "1")


if __name__ == "__main__":
    unittest.main()
