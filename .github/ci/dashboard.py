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
    "recovery": ("Database Recovery", "Restore PostgreSQL 16 into fresh storage. Verify Debian to Alpine migration and rejection of legacy volumes. Compare approved exports, private records, accounts and audit history."),
    "browsers": ("Browser Compatibility", "Compiled reporting preview in Chromium, Firefox and WebKit with synthetic data."),
    "authentication": ("Authentication Security", "First-use expiry, session invalidation, password rotation, account changes and administrator-assisted reset."),
    "performance": ("Performance Testing", "Four local clients and 80 authenticated reads. Each route must stay within 1,500 ms at p95 and 5,000 ms maximum."),
    "supply": ("Software Supply Chain", "Reporting lock integrity, npm advisory policy, linked Go modules, image metadata and dependency inventory."),
    "accessibility": ("Accessibility", "Keyboard navigation, accessible names and automated checks on selected Chromium reporting views."),
    "guides": ("Documentation and Links", "Guide links, translations, Compose settings, FAQ commands, POSIX file modes and Git and Docker privacy fixtures."),
    "release_check": ("Release Verification", "Reload the standalone reporting archive, check readiness and verify the downloaded ZIP, revision, dependency inventory and SHA-256 checksums."),
}
BASELINE = {
    "database": ("PostgreSQL Suites", "Server, database and assurance jobs, including permission tests and selected race checks. This row combines three jobs."),
    "interface": ("Web and Extension", "Panel enrollment, browser sessions, compiled screens, extension tests, translations and executive downloads."),
    "install": ("Fresh Reporting Installation", "Managed reporting, independent approval, export boundaries and persistence after service recreation."),
}
RELEASE = {
    "integrated": ("Integrated UI and API", "Browser enrollment, account changes and draft persistence against the managed reporting API and PostgreSQL."),
    "upgrade": ("Fresh Installation and Upgrade", "Start empty and upgrade the supported pre-account schema with existing records. Includes service restart."),
    "admin": ("Administrator Lifecycle", "Renew expired setup, rotate credentials, invalidate sessions, reactivate accounts and recover access using a second administrator."),
    "rbac": ("Role-Based Access Control", "Verify denied operations and role boundaries through the managed API."),
    "migration": ("Migration and Rollback", "Force a schema migration failure, confirm transactional rollback and retry. No binary downgrade."),
    "backup": ("Backup Integrity and Recovery", "Reject a damaged dump, restore a valid archive into empty storage and verify data, audit history and session exclusion."),
    "audit": ("Dependency Vulnerability Audit", "Trivy checks Go, npm and Python manifests and the PostgreSQL builds for managed reporting, source Compose and inline Compose. Critical or high findings block release. The integrated database test verifies fresh initialization, restart and existing Alpine data."),
    "sbom": ("SBOM and Build Provenance", "The reporting manifest covers the archive, dependency inventory, CycloneDX SBOM and build record."),
    "ai": ("Live AI Explainability", "Check synthetic evidence attribution, uncertainty and unsupported claims. Live verification applies only to the configured test model."),
    "privacy": ("AI Privacy and Data Leakage", "Exercise redaction and review boundaries with synthetic private canaries."),
    "delivery": ("External Notification Delivery", "Check synthetic webhook payloads and offline failures. Live verification requires an acknowledged receipt from the dedicated test receiver."),
    "load": ("Sustained Load and Reliability", "Four signed-in reporting sessions. Zero errors, bounded response times and a minimum read rate."),
    "tls": ("TLS and Reverse Proxy", "Validate the local certificate and HTTPS proxy boundary with isolated reporting services."),
    "devices": ("Accessibility and Real Devices", "Chromium and WebKit touch emulation, forced colors in Chromium and a separate human review."),
    "reproduce": ("Installation Guide Reproduction", "Run the documented preview commands, check readiness, read packaged help and stop the disposable project."),
}
INSTALLATION = {
    "private_files": ("guides", "Host File Permissions", "Disposable files exercise POSIX mode checks. Effective access on your host requires separate review."),
    "build_privacy": ("guides", "Git and Docker Privacy", "Synthetic filenames test Git and three Docker build contexts. File contents and history are outside the check."),
    "archive_check": ("release_check", "Reporting ZIP Integrity", "Check the reporting ZIP against its upload digest, manifest and commit. The archive covers only standalone reporting."),
}
GAPS = {
    "cli_runtime": ("Full CLI Installation", "A clean host installation, bundled requirements, first use, upgrade and removal remain unverified."),
    "docker_runtime": ("Full Docker Installation", "Separate component checks do not verify a combined image, its dependencies, first use, persistent restart, upgrade or rollback."),
    "runtime": ("Live Environments and OT", "No live targets or physical OT devices are connected."),
    "archive": ("Live Sandbox Restore", "The server test has no Docker socket or live workers. Reporting database recovery covers records only."),
    "production": ("Production and Failover", "Local TLS and bounded load use synthetic data. Production DNS, certificates, sustained capacity, upgrades from other versions, failover and customer backups require staging evidence."),
    "channels": ("Production Delivery", "A test receiver cannot establish routing, credentials or receipt by production email and chat providers."),
    "inventory": ("Other Runtime Dependencies", "Alpine excludes unfixed advisories from the feed. OS results exclude source-built PostgreSQL. Other images, unlocked downloads and the combined runtime OS remain outside this audit."),
}
STATES = {"success": "Passed", "failure": "Failed", "skipped": "Skipped", "cancelled": "Cancelled"}
COLORS = {"Passed": "ok", "Failed": "bad", "Cancelled": "bad", "Skipped": "warn",
          "Missing": "bad", "Untested": "gap", "Review Required": "warn",
          "Manual Review": "manual", "Partial": "warn"}
GROUPS = (("Release", "Release Checks", RELEASE), ("Checks", "Quality Checks", CHECKS),
          ("Baseline", "Baseline Suites", BASELINE), ("Untested", "Outside This Run", GAPS))
# Some release questions rely on the same jobs as the original quality controls.
EVIDENCE = {"admin": ["authentication"], "backup": ["recovery"], "sbom": ["release_check"],
            "upgrade": ["install", "upgrade"], "devices": ["devices", "accessibility"],
            "reproduce": ["guides", "reproduce"]}
OPTIONAL = {
    "ai": ("live_ai", "Partial", "Run Live AI Evaluation with approved provider credentials."),
    "delivery": ("live_delivery", "Partial", "Request Live Notification Receipt with a test receiver."),
    "devices": ("manual", "Manual Review", "Supply the completed device review issue for this commit."),
    "sbom": ("provenance", "Partial", "Signing is reserved for main and version tags."),
}
METRICS = {
    "performance": ("summary_p95_us", "summary_max_us", "report_p95_us", "report_max_us"),
    "load": ("load_clients", "load_seconds", "load_errors", "load_requests", "load_p95_us", "load_max_us"),
    "audit": ("manifests", "critical", "high", "medium", "low", "unknown"),
    "database": ("server_pct", "assurance_pct", "db_pct"),
}


def collect(needs, repo, sha, run, attempt, required=()):
    if not (re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", repo)
            and re.fullmatch("[0-9a-f]{40}", sha)
            and re.fullmatch("[1-9][0-9]*", run) and re.fullmatch("[1-9][0-9]*", attempt)):
        raise ValueError("missing or invalid GitHub run identity")
    root = f"https://github.com/{repo}"
    metrics, states = {}, {}
    for job in {*CHECKS, *BASELINE, *RELEASE, *[opt[0] for opt in OPTIONAL.values()]}:
        states[job] = STATES.get(needs.get(job, {}).get("result"), "Missing")
    for job, names in METRICS.items():
        outputs = needs.get(job, {}).get("outputs", {})
        for key in names:
            raw = str(outputs.get(key, ""))
            if key.endswith("_pct"):
                if re.fullmatch(r"\d{1,3}(\.\d{1,2})?", raw) and float(raw) <= 100:
                    metrics[key] = float(raw)
            elif re.fullmatch("[0-9]{1,12}", raw):
                metrics[key] = int(raw)
        if states[job] == "Passed" and not set(names) <= set(metrics):
            states[job] = "Missing"
    for suite in ("server", "db", "assurance"):
        for suffix in ("passed", "skipped"):
            field = f"{suite}_{suffix}"
            raw = str(needs.get("database", {}).get("outputs", {}).get(field, ""))
            if re.fullmatch("[0-9]{1,8}", raw):
                metrics[field] = int(raw)
    scan = needs.get("audit", {}).get("outputs", {})
    version = str(scan.get("busybox", ""))
    matched = re.fullmatch(r"(\d{1,4})\.(\d{1,4})\.(\d{1,4})-r(\d{1,5})", version)
    installation = {}
    for key, (job, _, _) in INSTALLATION.items():
        raw = needs.get(job, {}).get("outputs", {}).get(key)
        state = STATES.get(str(raw), "Missing")
        installation[key] = state
        if states[job] == "Passed" and state != "Passed":
            states[job] = state
    patch = None
    if (matched and tuple(map(int, matched.groups())) >= (1, 38, 0, 13)
            and str(scan.get("db_builds")) == "3" and metrics.get("manifests")):
        patch = {"version": version, "builds": 3}
    elif states["audit"] == "Passed":
        states["audit"] = "Missing"
    if states["load"] == "Passed" and (metrics["load_errors"] or not metrics["load_requests"]):
        states["load"] = "Failed"
    issue = str(needs.get("manual", {}).get("outputs", {}).get("issue", ""))
    if not re.fullmatch("[1-9][0-9]{0,9}", issue):
        issue = ""
        if states["manual"] == "Passed":
            states["manual"] = "Missing"
    rows, failures = [], set()
    for group, _, items in GROUPS:
        for key, (name, scope) in items.items():
            jobs = [] if group == "Untested" else list(EVIDENCE.get(key, [key]))
            pending = None
            if key in OPTIONAL:
                extra, status, reason = OPTIONAL[key]
                if extra not in required and states[extra] == "Skipped":
                    pending = status
                    scope += " " + reason
                else:
                    jobs.append(extra)
                    if states[extra] == "Passed":
                        scope += {"manual": f" Maintainer checklist #{issue} validated.",
                                  "provenance": " Signed in GitHub Actions.",
                                  "live_ai": " The live probe passed.",
                                  "live_delivery": " The live receiver confirmed delivery."}[extra]
            failures.update(job for job in jobs if states[job] != "Passed")
            state = next((s for s in ("Failed", "Cancelled", "Missing", "Skipped")
                          if any(states[j] == s for j in jobs)), pending or "Passed")
            if not jobs:
                state = "Untested"
            if key == "audit" and state == "Passed" and (metrics["critical"] or metrics["high"]):
                state = "Review Required"
            rows.append(dict(id=key, name=name, group=group, state=state, scope=scope, jobs=jobs))
    outstanding = any(row["state"] != "Passed" for row in rows if row["group"] == "Release")
    return dict(schema=2, databasePatch=patch, installationChecks=installation, revision=sha, repository=repo, attempt=int(attempt),
                source=f"{root}/commit/{sha}", run=f"{root}/actions/runs/{run}/attempts/{attempt}",
                guide=f"{root}/blob/{sha}/docs/testing-coverage.md",
                review=f"{root}/issues/{issue}" if issue and states["manual"] == "Passed" else "",
                result="Needs Review" if failures else "Passed",
                readiness="Checks Incomplete" if failures else "Review Required" if outstanding else "Checks Verified",
                failedJobs=sorted(failures), rows=rows, metrics=metrics)


def detail(row, m):
    extra = ""
    if row["id"] == "performance":
        for route in ("summary", "report"):
            p95, maximum = (m.get(f"{route}_{key}_us") for key in ("p95", "max"))
            if None not in (p95, maximum):
                extra += f" {route.title()} p95 {p95/1000:,.2f} ms, maximum {maximum/1000:,.2f} ms."
    if row["id"] == "load" and set(METRICS["load"]) <= m.keys():
        extra = (f" {m['load_requests']:,} reads over {m['load_seconds']} seconds, {m['load_errors']} errors."
                 f" p95 {m['load_p95_us']/1000:,.2f} ms, maximum {m['load_max_us']/1000:,.2f} ms.")
    if row["id"] == "audit" and set(METRICS["audit"]) <= m.keys():
        extra = (f" {m['manifests']} manifests. {m['critical']} critical, {m['high']} high, "
                 f"{m['medium']} medium, {m['low']} low and {m['unknown']} unknown.")
    if row["id"] == "database":
        for field, label in [("server_pct", "Server"), ("db_pct", "Database"), ("assurance_pct", "Assurance")]:
            if field in m:
                extra += f" {label} statements {m[field]}%."
                suite = field.removesuffix("_pct")
                if suite + "_passed" in m and suite + "_skipped" in m:
                    extra += f" {m[suite + '_passed']:,} passed, {m[suite + '_skipped']:,} skipped."
    return row["scope"] + extra


def render(data, dest):
    dest = Path(dest)
    dest.mkdir(parents=True, exist_ok=True)
    if any(dest.iterdir()):
        raise ValueError("use an empty directory")
    rows = data["rows"]
    release = [r for r in rows if r["group"] == "Release"]
    passed = sum(r["state"] == "Passed" for r in release)
    issues = sum(r["state"] not in ("Passed", "Untested") for r in rows)
    subtitle = f"{passed} of {len(release)} release checks verified"
    installation_scope = json.loads((ROOT / "docs/installation-status.json").read_bytes())["en"]["scope"]
    md = ["# ARTEX 2.0 Release Readiness", "",
          f"[Commit {data['revision'][:8]}]({data['source']}) · [Run]({data['run']}) · [Test Guide]({data['guide']})",
          "", f"Required automation · {data['result']}. {subtitle}. {data['readiness']}.",
          "", installation_scope,
          "", "Quality and baseline rows can supply evidence for release checks. Counts overlap.", ""]
    guide = data["guide"].rsplit("/", 2)[0] + "/INSTALL.md"
    md.extend(["## CLI and Docker Checks", ""])
    checks = []
    for key, (_, label, description) in INSTALLATION.items():
        state = data["installationChecks"][key]
        md.append(f"- {label} · {state}. {description}")
        checks.append(f'<p><strong>{escape(label)} · {escape(state)}</strong><br>{escape(description)}</p>')
    md.extend(["", f"[Privacy Checks]({guide}#privacy-checks) · [Outstanding Verification]({guide}#outstanding-verification)", ""])
    patch = data.get("databasePatch")
    patch_label = (f"BusyBox {patch['version']} in {patch['builds']} builds"
                   if patch else "Patch evidence unavailable")
    scope = ("The audit checks busybox, busybox-binsh and ssl_client in the managed, source Compose "
             "and inline PostgreSQL builds. The combined application image remains outside the audit.")
    maintenance = data["guide"].rsplit("/", 1)[0] + "/package-maintenance.md"
    md.extend(["## Database Patch Evidence", "", patch_label + ". " + scope, "",
               f"[Package Maintenance]({maintenance}) · [Run Artifacts]({data['run']}#artifacts)", "",
               "This run produces Actions artifacts. It does not publish a GitHub Release or registry package.", ""])
    if data["review"]:
        md.extend([f"[Device Review]({data['review']})", ""])
    sections = []
    for group, title, items in GROUPS:
        md.extend([f"## {title}", "", "| Area | Status | Scope |", "| --- | --- | --- |"])
        body = []
        for number, row in enumerate((r for r in rows if r["group"] == group), 1):
            state, name = row["state"], row["name"]
            info = detail(row, data["metrics"])
            md.append(f"| {name} | {state} | {info} |")
            link = f' <a href="{data["review"]}">Review Issue</a>' if row["id"] == "devices" and data["review"] else ""
            body.append(f'<tr id="{row["id"]}" data-state="{state}"><th data-index="{number:02d}" scope="row">{escape(name)}</th>'
                        f'<td><span class="state {COLORS[state]}">{state}</span></td><td>{escape(info)}{link}</td></tr>')
        md.append("")
        sections.append(f'<section data-group="{group}"><h2>{title} <span>{len(items)}</span></h2><table aria-label="{title}">'
                        '<thead><tr><th scope="col">Area</th><th scope="col">Status</th><th scope="col">Verification Scope</th></tr></thead>'
                        f'<tbody>{"".join(body)}</tbody></table></section>')
    bar = "".join(f'<a class="{COLORS[r["state"]]}" href="#{r["id"]}" aria-label="{i} / {escape(r["name"])} · {r["state"]}" '
                  f'title="{escape(r["name"])} · {r["state"]}">{i}</a>' for i, r in enumerate(release, 1))
    logo = base64.b64encode((ROOT / "web/public/brand-mark.svg").read_bytes()).decode("ascii")
    template = Template(Path(__file__).with_name("dashboard.html").read_text(encoding="utf-8"))
    html = template.substitute(logo=logo, revision=data["revision"][:8], source=data["source"],
                               run=data["run"], guide=data["guide"], attempt=data["attempt"], result=data["result"],
                               installation_scope=escape(installation_scope), install_guide=escape(guide), checks="".join(checks),
                               patch_label=escape(patch_label), patch_scope=escape(scope), maintenance=maintenance,
                               status="ok" if not issues else "bad" if data["failedJobs"] else "warn",
                               decision=data["readiness"], subtitle=subtitle, bar=bar, issues=issues,
                               gaps=len(GAPS), sections="".join(sections), count=len(rows),
                               repo=data["repository"], metrics=json.dumps(data["metrics"], sort_keys=True))
    for name, content in (("coverage.json", json.dumps(data, indent=2, ensure_ascii=False)),
                          ("coverage.md", "\n".join(md)), ("index.html", html)):
        (dest / name).write_bytes((content + "\n").encode("utf-8"))
    manifest = "".join(f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}\n" for p in sorted(dest.iterdir()))
    (dest / "SHA256SUMS").write_bytes(manifest.encode("ascii"))


def expected():
    gates = {"EXPECT_SIGN": "provenance", "EXPECT_AI": "live_ai", "EXPECT_DELIVERY": "live_delivery",
             "EXPECT_MANUAL": "manual"}
    required = [job for flag, job in gates.items() if os.getenv(flag) == "true"]
    return collect(json.loads(os.environ["QUALITY_RESULTS"]), os.environ["GITHUB_REPOSITORY"],
                   os.environ["GITHUB_SHA"], os.environ["GITHUB_RUN_ID"], os.environ["GITHUB_RUN_ATTEMPT"], required)


def verify(dest):
    from tempfile import TemporaryDirectory
    data = json.loads((dest / "coverage.json").read_bytes())
    if "QUALITY_RESULTS" in os.environ and data != expected():
        raise ValueError("Report differs from the current workflow")
    with TemporaryDirectory() as temp:
        render(data, temp)
        for name in ("coverage.json", "coverage.md", "index.html", "SHA256SUMS"):
            if (dest / name).read_bytes() != (Path(temp) / name).read_bytes():
                raise ValueError("Report mismatch in " + name)
    if data["result"] != "Passed" or data["failedJobs"]:
        raise ValueError("Required checks did not all pass. See the readiness report.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--verify", action="store_true")
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    if args.verify:
        verify(args.directory)
    else:
        render(expected(), args.directory)
