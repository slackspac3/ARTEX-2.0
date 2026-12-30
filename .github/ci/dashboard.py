"""Render a commit-specific test report using only allowlisted workflow data."""
import argparse
import base64
import hashlib
from html import escape
import json
import os
from pathlib import Path
import re
from string import Template

ROOT = Path(__file__).resolve().parents[2]
CHECKS = {
    "notification": ("Notification Isolation", "Local DNS, HTTP redirects and SMTP allow and deny cases inside private Linux namespaces."),
    "explainability": ("AI Explainability Regression", "Six deterministic checks for attribution, conflicting evidence, timing, OT impact, publication and retest decisions."),
    "recovery": ("Database Recovery", "Restore a PostgreSQL 16 dump into empty storage. Compare approved exports, private records, accounts and audit history."),
    "browsers": ("Browser Compatibility", "Compiled reporting preview in Chromium, Firefox and WebKit with synthetic data."),
    "authentication": ("Authentication Security", "First-use expiry, session invalidation, password rotation, account changes and administrator-assisted reset."),
    "performance": ("Performance Testing", "Four local clients and 80 authenticated reads. Each route must stay within 1,500 ms at p95 and 5,000 ms maximum."),
    "supply": ("Software Supply Chain", "Reporting lock integrity, npm advisory policy, linked Go modules, image metadata and dependency inventory."),
    "accessibility": ("Accessibility", "Keyboard navigation, accessible names and automated checks on selected Chromium reporting views."),
    "guides": ("Documentation and Links", "Local paths and headings, translated checkout commands, Compose settings, accounts example and FAQ commands."),
    "release_check": ("Release Verification", "Reload the standalone reporting archive, check readiness and verify revision, dependency inventory and SHA-256 checksums."),
}
BASELINE = {
    "database": ("PostgreSQL Suites", "Server, database and assurance jobs, including permission tests and selected race checks. This row combines three jobs."),
    "interface": ("Web and Extension", "Panel enrollment, browser sessions, compiled screens, extension tests, translations and executive downloads."),
    "install": ("Fresh Reporting Installation", "Managed reporting, independent approval, export boundaries and persistence after service recreation."),
}
GAPS = {
    "runtime": ("Combined Application and OT", "The bundled offensive runtime, workers, proxy and live targets are outside this isolated workflow. No physical OT equipment is connected."),
    "provider": ("Live AI Provider", "No private model configuration is provided. Synthetic review examples cannot measure a live provider’s accuracy."),
    "archive": ("Live Sandbox Restore", "The isolated server suite has no Docker socket or live workers. Database restore covers reporting records only."),
    "delivery": ("External Delivery", "Private fixtures replace live email, webhook and chat providers. Production routing and credentials remain untested."),
    "operations": ("Production and Load", "No customer backups, production TLS, failover, version upgrades or sustained capacity test. The latency check measures a small synthetic workload."),
    "manual": ("Manual Accessibility and Devices", "Automated browser checks cover selected flows. Screen readers, usability, physical devices and OS combinations need separate review."),
    "deps": ("Full Dependency Audit", "The inventory and npm checks cover reporting. No comprehensive Go advisory, operating system or full application vulnerability assessment is claimed."),
}
STATES = {"success": "Passed", "failure": "Failed", "skipped": "Skipped", "cancelled": "Cancelled"}
COLORS = {"Passed": "ok", "Failed": "bad", "Cancelled": "warn", "Skipped": "warn",
          "Missing": "warn", "Untested": "gap"}


def collect(needs, repo, sha, run, attempt):
    if not (re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo)
            and re.fullmatch("[0-9a-f]{40}", sha)
            and re.fullmatch("[1-9][0-9]*", run) and re.fullmatch("[1-9][0-9]*", attempt)):
        raise ValueError("missing or invalid GitHub run identity")
    root = f"https://github.com/{repo}"
    rows = []
    for group, items in (("Checks", CHECKS), ("Baseline", BASELINE), ("Untested", GAPS)):
        for key, (name, scope) in items.items():
            state = "Untested" if group == "Untested" else STATES.get(needs.get(key, {}).get("result"), "Missing")
            rows.append(dict(id=key, name=name, group=group, state=state, scope=scope))
    metrics = {}
    values = needs.get("performance", {}).get("outputs", {})
    for route in ("summary", "report"):
        for measurement in ("p95", "max"):
            key = f"{route}_{measurement}_us"
            value = values.get(key, "")
            if re.fullmatch("[0-9]{1,12}", str(value)):
                metrics[key] = int(value)
    complete = all(row["state"] == "Passed" for row in rows if row["group"] != "Untested")
    return dict(schema=1, revision=sha, repository=repo, attempt=int(attempt),
                source=f"{root}/commit/{sha}", run=f"{root}/actions/runs/{run}/attempts/{attempt}",
                guide=f"{root}/blob/{sha}/docs/testing-coverage.md",
                result="Passed" if complete else "Needs Review", rows=rows, metrics=metrics)


def timing(data):
    result = []
    for route, title in (("summary", "Summary"), ("report", "Report")):
        metrics = data["metrics"]
        p95, maximum = (metrics.get(f"{route}_{key}_us") for key in ("p95", "max"))
        if p95 is not None and maximum is not None:
            result.append(f"{title} p95 {p95 / 1000:,.2f} ms, maximum {maximum / 1000:,.2f} ms")
    return " · ".join(result)


def render(data, dest):
    dest = Path(dest)
    dest.mkdir(parents=True, exist_ok=True)
    if any(dest.iterdir()):
        raise ValueError("use an empty directory")
    rows = data["rows"]
    checks = [r for r in rows if r["group"] == "Checks"]
    passed = sum(r["state"] == "Passed" for r in checks)
    issues = sum(r["state"] not in ("Passed", "Untested") for r in rows)
    subtitle = f"{passed} of {len(checks)} checks passed"
    md = ["# ARTEX 2.0 Testing Coverage", "",
          f"[Commit {data['revision'][:8]}]({data['source']}) · [Run]({data['run']}) · [Reading the Report]({data['guide']})",
          "", f"{data['result']}. {subtitle}. Counts refer to checks, not code coverage.", ""]
    sections = []
    for group, title in (("Checks", "Quality Checks"), ("Baseline", "Baseline Suites"), ("Untested", "Untested Areas")):
        md.extend([f"## {title}", "", "| Area | Status | Scope |", "| --- | --- | --- |"])
        body = []
        for row in rows:
            if row["group"] != group:
                continue
            state, name, detail = row["state"], row["name"], row["scope"]
            if row["id"] == "performance" and timing(data):
                detail += " " + timing(data) + "."
            md.append(f"| {name} | {state} | {detail} |")
            body.append(f'<tr data-state="{state}"><th scope="row">{escape(name)}</th>'
                        f'<td><span class="state {COLORS[state]}">{state}</span></td><td>{escape(detail)}</td></tr>')
        md.append("")
        sections.append(f'<section data-group="{group}"><h2>{title}</h2><table aria-label="{title}">'
                        '<thead><tr><th scope="col">Area</th><th scope="col">Status</th><th scope="col">Scope</th></tr></thead>'
                        f'<tbody>{"".join(body)}</tbody></table></section>')
    bar = "".join(f'<span class="{COLORS[r["state"]]}" title="{escape(r["name"])} · {r["state"]}"></span>' for r in checks)
    logo = base64.b64encode((ROOT / "web/public/brand-mark.svg").read_bytes()).decode("ascii")
    template = Template(Path(__file__).with_name("dashboard.html").read_text(encoding="utf-8"))
    html = template.substitute(logo=logo, revision=data["revision"][:8], source=data["source"],
                               run=data["run"], guide=data["guide"], attempt=data["attempt"], result=data["result"],
                               status="ok" if not issues else "warn", subtitle=subtitle, bar=bar,
                               issues=issues, gaps=len(GAPS), sections="".join(sections))
    for name, content in (("coverage.json", json.dumps(data, indent=2, ensure_ascii=False)),
                          ("coverage.md", "\n".join(md)), ("index.html", html)):
        (dest / name).write_bytes((content + "\n").encode("utf-8"))
    manifest = "".join(f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n" for p in sorted(dest.iterdir()))
    (dest / "SHA256SUMS").write_bytes(manifest.encode("ascii"))


def expected():
    return collect(json.loads(os.environ["QUALITY_RESULTS"]), os.environ["GITHUB_REPOSITORY"],
                   os.environ["GITHUB_SHA"], os.environ["GITHUB_RUN_ID"], os.environ["GITHUB_RUN_ATTEMPT"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--verify", action="store_true")
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    if args.verify:
        data = json.loads((args.directory / "coverage.json").read_bytes())
        if data["result"] != "Passed":
            raise SystemExit("Required checks did not all pass. See the coverage report.")
    else:
        render(expected(), args.directory)
