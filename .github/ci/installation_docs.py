"""Keep installation status consistent across the fork. Only --write edits files."""
import argparse
from difflib import unified_diff
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
SOURCE = "docs/installation-status.json"
# Unused Markdown reference definitions stay hidden in GitHub, React and offline help.
BEGIN = "[artex-install-status-begin]: #"
END = "[artex-install-status-end]: #"
LANGUAGES = ("en", "de", "id", "ja", "ru", "zh-CN")
EVIDENCE = {"dependency-audit", "testing-coverage", "panel-recovery-linux-amd64"}
RETIRED = ("verified-reporting", "reporting-inventory", "compose.reporting.yml",
           "compose.reporting-managed.yml")
FULL = {"docs/reporting-faq.md", "docs/fork-differences.md"}
BRIEF = {
    "docs/install-video-script.md", "docs/OPS.md", "docs/testing-coverage.md",
    "docs/reporting-verification.md", "reporting/README.md", "docs/package-maintenance.md",
    "docs/enterprise-readiness.md", "deploy/helm/artex/README.md",
}


def load_status():
    info = json.loads((ROOT / SOURCE).read_text(encoding="utf-8"))
    if set(info) != set(LANGUAGES):
        raise ValueError(f"Review translations in {SOURCE}")
    for locale in LANGUAGES:
        d = info[locale]
        if set(d) != {"intro", "headers", "CLI", "Docker", "scope", "faq"}:
            raise ValueError(f"{locale}: expected two installation paths, CLI and Docker")
        if len(d["headers"]) != 3 or len(d["CLI"]) != 2 or len(d["Docker"]) != 2:
            raise ValueError(f"{locale}: incomplete installation table")
        cells = [d["intro"], *d["headers"], *d["CLI"], *d["Docker"], d["scope"], d["faq"]]
        if any(not isinstance(s, str) or not s.strip() or re.search(r"[\r\n|<>]", s) for s in cells):
            raise ValueError(f"{locale}: expected plain text in each cell")
    return info


def targets():
    for stem, locales in (("INSTALL", LANGUAGES), ("README", ("en", "de", "id", "zh-CN"))):
        for locale in locales:
            suffix = "" if locale == "en" else "." + locale
            yield f"{stem}{suffix}.md", locale, True
    for path in sorted(FULL | BRIEF):
        yield path, "en", path in FULL


def block(info, path, locale, full):
    d = info[locale]
    rows = [BEGIN, ""]
    if full:
        rows += [d["intro"], "", "| " + " | ".join(d["headers"]) + " |", "| --- | --- | --- |"]
        for name in ("CLI", "Docker"):
            rows.append(f"| {name} | " + " | ".join(d[name]) + " |")
        rows.append("")
    rows.append(d["scope"])
    if path != "docs/reporting-faq.md":
        # Reporting Help rewrites local links. The web panel uses an absolute URL.
        if path == "docs/package-maintenance.md":
            link = "https://github.com/slackspac3/ARTEX-2.0/blob/main/docs/reporting-faq.md"
        else:
            route = {"docs": "", "reporting": "../docs/", "deploy/helm/artex": "../../../docs/"}
            link = route.get(Path(path).parent.as_posix(), "docs/") + "reporting-faq.md"
        rows[-1] += f" [{d['faq']}]({link}#installation-faq)"
    return "\n".join([*rows, "", END])


def replace_block(text, content, name):
    if text.count(BEGIN) != 1 or text.count(END) != 1 or text.index(BEGIN) > text.index(END):
        raise ValueError(f"{name}: restore exactly one installation status block")
    return text[:text.index(BEGIN)] + content + text[text.index(END) + len(END):]


def check_evidence(workflow):
    """Allow two evidence archives and the standalone administrator recovery kit."""
    names = re.findall(r"(?m)^\s*name:\s*([a-z0-9-]+)-\${{\s*github\.run_attempt\s*}}\s*$", workflow)
    uploads = re.findall(r"(?m)^\s*-?\s*uses:\s*actions/upload-artifact@", workflow)
    if (set(names) != EVIDENCE or len(names) != len(EVIDENCE)
            or len(uploads) != len(EVIDENCE) or any(old in workflow for old in RETIRED)):
        raise ValueError("CI must upload only the dependency audit, testing coverage and panel recovery kit")


def sync(write=False):
    info = load_status()
    check_evidence((ROOT / ".github/workflows/artex-ci.yml").read_text(encoding="utf-8"))
    pending = []
    destinations = list(targets())
    for name, locale, full in destinations:
        path = ROOT / name
        if path.is_symlink() or not path.resolve().is_relative_to(ROOT):
            raise ValueError(f"Unsafe documentation target: {name}")
        raw = path.read_bytes()
        src = raw.decode("utf-8").replace("\r\n", "\n")
        expected = replace_block(src, block(info, name, locale, full), name)
        if any(old in expected for old in RETIRED):
            raise ValueError(f"{name}: remove retired reporting package references")
        if src != expected:
            pending.append((name, src, expected, b"\r\n" in raw))
    for name, before, after, crlf in pending:
        if write:
            (ROOT / name).write_bytes((after.replace("\n", "\r\n") if crlf else after).encode("utf-8"))
            print(f"Updated {name}")
        else:
            sys.stderr.writelines(unified_diff(before.splitlines(True), after.splitlines(True),
                                               fromfile=name, tofile=f"{name} (expected)", n=1))
    if pending and not write:
        raise ValueError("Run python3 -B .github/ci/installation_docs.py --write and review the changes")
    print(f"PASS {len(destinations)} installation status blocks in {len(LANGUAGES)} languages")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    try:
        sync(parser.parse_args().write)
    except (ValueError, OSError) as exc:
        sys.exit(str(exc))
