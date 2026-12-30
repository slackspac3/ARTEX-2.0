"""Require an explicit, revision-specific human checklist on an owner-approved run."""
import json
import os
import re
import subprocess

TASKS = ("Keyboard and Focus", "Screen Reader and Alerts", "Zoom and Reflow",
         "Physical Phone and Touch", "Report Review and Printing")


def validate(issue, revision):
    if ("pull_request" in issue or issue["state"] != "closed" or issue.get("state_reason") != "completed"
            or issue["author_association"] not in ("OWNER", "MEMBER", "COLLABORATOR")):
        raise ValueError("Use a completed review issue written by a maintainer")
    body = issue["body"].splitlines()
    if f"Revision {revision}" not in body:
        raise ValueError("Review must name this exact commit")
    for task in TASKS:
        if f"- [x] {task}" not in body or f"- [ ] {task}" in body:
            raise ValueError("Missing completed review item " + task)
    if set(body) & {"Device | Hardware and operating system", "Browser | Name and version",
                    "Screen Reader | Name and version", "Observations | Results and any limits"}:
        raise ValueError("Replace all template details with actual observations")
    for key in ("Device", "Browser", "Screen Reader", "Observations"):
        if not any(line.startswith(key + " | ") and len(line.split(" | ", 1)[1].strip()) >= 3 for line in body):
            raise ValueError("Missing review detail " + key)


if __name__ == "__main__":
    number = os.environ["DEVICE_ISSUE"]
    if not re.fullmatch(r"[1-9][0-9]{0,9}", number):
        raise SystemExit("Expected a review issue number")
    path = "repos/" + os.environ["GITHUB_REPOSITORY"] + "/issues/" + number
    issue = json.loads(subprocess.check_output(["gh", "api", path]))
    validate(issue, os.environ["GITHUB_SHA"])
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="ascii") as out:
        print(f"issue={number}", file=out)
    print("Validated the maintainer's checklist for this revision.")
