import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from dashboard import BASELINE, CHECKS, GAPS, collect, render


class DashboardTest(unittest.TestCase):
    def setUp(self):
        self.results = {name: {"result": "success"} for name in {**CHECKS, **BASELINE}}

    def data(self):
        return collect(self.results, "example/project", "a" * 40, "123", "1")

    def test_all_green_retains_limits(self):
        report = self.data()
        self.assertEqual(report["result"], "Passed")
        self.assertEqual(len(CHECKS), 10)
        self.assertEqual(sum(row["state"] == "Untested" for row in report["rows"]), len(GAPS))

    def test_missing_cancelled_or_skipped_cannot_pass(self):
        for name in self.results:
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
            self.assertEqual(json.loads((dest / "coverage.json").read_bytes())["result"], "Needs Review")

    def test_run_metadata_validation(self):
        with self.assertRaises(ValueError):
            collect({}, "user/repo", "<script>", "1", "1")


if __name__ == "__main__":
    unittest.main()
