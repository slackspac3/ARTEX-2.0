"""Inventory tracked software manifests, then scan them and the managed database OS."""
import argparse
from collections import Counter
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

LEVELS = ("UNKNOWN", "LOW", "MEDIUM", "HIGH", "CRITICAL")


def stage(folder):
    # Copy data only. Do not install or execute application dependencies.
    files = subprocess.check_output(["git", "ls-files", "-z"]).decode().strip("\0").split("\0")
    inputs = {}
    for name in files:
        path = Path(name)
        if path.name in ("package-lock.json", "go.mod", "requirements.txt"):
            target = folder / path
        elif re.fullmatch(r"requirements[-\w]*\.lock", path.name):
            target = folder / path / "requirements.txt"
        else:
            continue
        if path.is_symlink():
            raise ValueError("Unexpected symlink in dependency files")
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(path, target)
        inputs[target.relative_to(folder).as_posix()] = name
    if not {"go.mod", "web/package-lock.json", "requirements-system.lock"} <= set(inputs.values()):
        raise ValueError("Incomplete repository inventory")
    return inputs


def scan(command, target, dest):
    subprocess.run(["trivy", command, "--scanners", "vuln", "--list-all-pkgs",
                    *(["--include-dev-deps"] if command == "fs" else ["--pkg-types", "os"]),
                    "--offline-scan",
                    "--timeout", "10m", "--no-progress", "--format", "json",
                    "--output", str(dest), str(target)], check=True)
    return json.loads(dest.read_bytes())


def summarize(source, database, inputs):
    found = set()
    alerts = []
    counts = Counter()
    packages = 0
    for report, kind in [(source, "source"), (database, "database")]:
        for row in report["Results"]:
            if kind == "database" and row.get("Class") != "os-pkgs":
                continue
            target = row["Target"].removeprefix("./")
            if kind == "source" and target not in inputs:
                continue
            if row.get("Packages"):
                found.add(target if kind == "source" else "postgres:16")
                packages += len(row["Packages"])
            for item in row.get("Vulnerabilities", []):
                level = item.get("Severity", "UNKNOWN")
                if level not in LEVELS:
                    raise ValueError("Invalid severity")
                counts[level] += 1
                alerts.append(dict(target=inputs.get(target, "postgres:16"), level=level,
                                   package=item["PkgName"], installed=item["InstalledVersion"],
                                   fix=item.get("FixedVersion", ""), advisory=item["VulnerabilityID"]))
    missing = (set(inputs) | {"postgres:16"}) - found
    if missing:
        raise ValueError(f"Missing scanner package lists for {sorted(missing)}")
    return dict(manifests=sorted(inputs.values()), packageOccurrences=packages,
                databaseImage=database["Metadata"]["ImageID"],
                severity={key: counts[key] for key in LEVELS}, findings=alerts)


def main(dest):
    if not re.fullmatch(r"[0-9a-f]{40}", os.environ["GITHUB_SHA"]):
        raise ValueError("Missing revision")
    dest.mkdir(parents=True, exist_ok=False)
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        inputs = stage(root / "src")
        src = scan("fs", root / "src", root / "dependencies.json")
        subprocess.run(["docker", "pull", "postgres:16"], check=True)
        db = scan("image", "postgres:16", root / "postgres.json")
        report = summarize(src, db, inputs)
    report["revision"] = os.environ["GITHUB_SHA"]
    report["scanner"] = subprocess.check_output(["trivy", "--version"], text=True).strip()
    path = dest / "advisories.json"
    path.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    (dest / "SHA256SUMS").write_text(hashlib.sha256(path.read_bytes()).hexdigest() + "  advisories.json\n")
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as out:
        for key, value in report["severity"].items():
            print(f"{key.lower()}={value}", file=out)
        print(f"manifests={len(inputs)}", file=out)
    print("Advisory occurrences", report["severity"])
    if report["severity"]["CRITICAL"] or report["severity"]["HIGH"]:
        print("::warning::High or critical advisories require review before release. See advisories.json.")


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("dest", type=Path)
    main(cli.parse_args().dest)
