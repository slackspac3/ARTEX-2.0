import json
import unittest

from upstream_review import ROOT, summary


class UpstreamTest(unittest.TestCase):
    def setUp(self):
        self.register = json.loads((ROOT / "docs/upstream-review.json").read_text())

    def test_current(self):
        result = summary(self.register, lambda _: {"object": {"sha": self.register["observed"]}})
        self.assertIn("0 commits since observation", result)
        self.assertIn(f"{len(self.register['pending'])} open reviews", result)

    def test_new_and_changed_history(self):
        def fetch(endpoint):
            if endpoint.startswith("git/"):
                return {"object": {"sha": "b"*40}}
            return {"status": "ahead", "ahead_by": 4, "behind_by": 0}
        self.assertIn("4 commits since observation", summary(self.register, fetch))
        for change in ({"behind_by": 1}, {"ahead_by": -1}, {"status": "diverged"}):
            with self.assertRaises(ValueError):
                summary(self.register, lambda url: {**fetch(url), **change})

    def test_invalid_ids_cannot_control_queries(self):
        for key in ("observed", "fork_point", "repository"):
            with self.assertRaises(ValueError):
                summary({**self.register, key: "../bad"}, lambda _: self.fail("unexpected call"))
        with self.assertRaises(ValueError):
            summary(self.register, lambda _: {"object": {"sha": "unexpected"}})
