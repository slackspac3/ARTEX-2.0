"""Exercise the summary writer with synthetic counters and no Docker daemon."""
import os
from pathlib import Path
import shlex
import subprocess
from tempfile import TemporaryDirectory
import unittest


class TestSuiteSummaries(unittest.TestCase):
    @unittest.skipUnless(os.name == "posix", "The suite wrapper runs on Linux")
    def test_binary_log_keeps_only_public_failure_names(self):
        script = Path(__file__).with_name("postgres-tests.sh").read_text()
        command = next(line.strip() for line in script.splitlines()
                       if line.strip().startswith("LC_ALL=C grep -aEo "))
        args = shlex.split(command.split(" /tmp/results", 1)[0])[1:]
        log = (b"private-marker\0more-private-text\n"
               b"--- FAIL: TestRecordDecision (1.23s)\n"
               b"    --- FAIL: TestRecordDecision/private-marker (1.23s)\n"
               b"--- FAIL: TestCase_2/private-marker (0.01s)\n"
               b"panic: test timed out after 30m\n")
        result = subprocess.run(args, input=log, check=True, capture_output=True,
                                env={"PATH": os.defpath, "LC_ALL": "C"})
        self.assertEqual(result.stdout.splitlines(), [
            b"--- FAIL: TestRecordDecision", b"--- FAIL: TestCase_2",
            b"panic: test timed out",
        ])
        self.assertEqual(result.stderr, b"")

    @unittest.skipUnless(os.name == "posix", "The suite wrapper runs on Linux")
    def test_maintenance_totals_and_summary(self):
        wrapper = Path(__file__).with_name("run-suite.sh").resolve()
        for suite, title in {
            "denials": "Approval Denial Tests",
            "limits": "Rate Limit Tests",
            "metrics": "Model Usage Tests",
            "privacy": "Privacy Tests",
            "chronology": "Archive Ordering Tests",
            "storage": "Archive Cancellation Tests",
            "rotation": "Panel Key Rotation Tests",
            "service": "Service Error Tests",
        }.items():
            with self.subTest(suite=suite), TemporaryDirectory() as folder:
                summary = Path(folder, "summary")
                output = Path(folder, "output")
                # Only the input to the summary parser is simulated. The wrapper
                # runs with private output files so these numbers stay local.
                subprocess.run(
                    ["bash", "-c", """
                    docker() {
                        echo 'fixture-only'
                        echo 'Top-level tests passed 12, skipped 3'
                    }
                    source "$1" "$2" fixture
                    """, "test", str(wrapper), suite],
                    cwd=folder, check=True, stdout=subprocess.PIPE,
                    env={"PATH": os.defpath, "GITHUB_OUTPUT": str(output),
                         "GITHUB_STEP_SUMMARY": str(summary)},
                )
                self.assertEqual(output.read_text().splitlines(),
                                 [f"{suite}_passed=12", f"{suite}_skipped=3"])
                text = summary.read_text()
                self.assertIn("### " + title, text)
                self.assertIn("Top-level tests passed 12, skipped 3", text)
                self.assertNotIn("fixture-only", text)
