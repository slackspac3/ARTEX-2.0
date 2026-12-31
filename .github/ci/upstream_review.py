"""Review public maintenance metadata without checking out upstream code."""
import datetime as dt
import json
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[2]
REPO = "BaaRai/ARTEX"


def checked(value):
    if not isinstance(value, str) or not re.fullmatch("[a-f0-9]{40}", value):
        raise ValueError("Expected a full commit ID")
    return value


def validate(register):
    if register["repository"] != REPO:
        raise ValueError("Unexpected upstream")
    checked(register["fork_point"])
    checked(register["observed"])
    dt.date.fromisoformat(register["observed_on"])
    seen = set()
    for item in register["pending"]:
        key = item["commit"]
        if (not re.fullmatch("[a-f0-9]{8,40}", key) or key in seen or
                not re.fullmatch("[A-Za-z ]{4,80}", item["review"])):
            raise ValueError("Invalid pending review")
        seen.add(key)


def metadata(endpoint):
    result = subprocess.run(["curl", "--disable", "--proto", "=https", "--fail",
                             "--silent", "--show-error", "--max-time", "30",
                             "--retry", "2", "--max-filesize", "16777216",
                             f"https://api.github.com/repos/{REPO}/{endpoint}"],
                            capture_output=True, check=True)
    return json.loads(result.stdout)


def summary(register, fetch):
    validate(register)
    observed = register["observed"]
    head = checked(fetch("git/ref/heads/main")["object"]["sha"])
    count = 0
    if head != observed:
        delta = fetch(f"compare/{observed}...{head}?per_page=1")
        count = delta["ahead_by"]
        if (delta["status"] != "ahead" or type(count) is not int or count < 1 or delta["behind_by"] != 0):
            raise ValueError("History changed. Reconcile the register manually.")
    rows = [
        "## Upstream Maintenance Review", "",
        f"Observed on {register['observed_on']} at {observed}. Current upstream head is {head}.",
        f"{count} commits since observation. {len(register['pending'])} open reviews.",
        "", "### Outstanding Reviews", "",
    ]
    rows.extend(f"- {item['review']} ({item['commit']})" for item in register["pending"])
    rows.extend(["", "Follow docs/upstream-maintenance.md before accepting a change.",
                 "The check counts commits only. It cannot certify fixes or merge changes."])
    return "\n".join(rows)


if __name__ == "__main__":
    register = json.loads((ROOT / "docs/upstream-review.json").read_text(encoding="utf8"))
    print(summary(register, metadata))
