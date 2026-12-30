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
import uuid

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
    if not {"go.mod", "web/package-lock.json", "requirements-system.lock",
            "requirements-bbot.lock", "requirements-bbot-meteorjson.lock",
            "sandbox/rea/package-lock.json", "reporting/package-lock.json"} <= set(inputs.values()):
        raise ValueError("Incomplete repository inventory")
    return inputs


def scan(command, target, dest):
    subprocess.run(["trivy", command, "--scanners", "vuln", "--list-all-pkgs",
                    *(["--include-dev-deps"] if command == "fs" else ["--pkg-types", "os", "--image-src", "docker"]),
                    "--offline-scan",
                    "--timeout", "10m", "--no-progress", "--format", "json",
                    "--output", str(dest), str(target)], check=True)
    return json.loads(dest.read_bytes())


def validate_database(report, image_id, tag):
    meta = report["Metadata"]
    system = meta["OS"]
    if (not re.fullmatch("sha256:[a-f0-9]{64}", image_id) or meta["ImageID"] != image_id
            or tag not in meta["RepoTags"]):
        raise ValueError("Scanned image differs from the local Compose build")
    if (system["Family"] != "alpine" or not system["Name"].startswith("3.25.")
            or system.get("EOSL")):
        raise ValueError("Unexpected database OS")
    inventory = {item["Name"]: item["Version"] for row in report["Results"]
                 if row.get("Class") == "os-pkgs" for item in row.get("Packages", [])}
    expected = {"musl", "libuuid", "libxml2", "busybox", "busybox-binsh", "ssl_client",
                "krb5-libs", "alpine-release", "libncursesw"}
    if not expected <= inventory.keys() or not all(inventory.values()):
        raise ValueError("Incomplete APK inventory")
    return inventory


def database_scan(root):
    # Build the deployed service under an ephemeral tag. Do not replace a local
    # installation or scan a floating upstream tag instead of the patched image.
    env = dict(os.environ, REPORTING_SECRETS_DIR=str(root))
    compose = ["docker", "compose", "-f", "compose.reporting-managed.yml"]
    config = json.loads(subprocess.check_output(compose + ["config", "--format", "json"], env=env))
    service = config["services"]["database"]
    build = service["build"]
    dockerfile = Path(build["context"]) / build["dockerfile"]
    if dockerfile != Path("reporting/postgres/Dockerfile").resolve() or not build["no_cache"]:
        raise ValueError("Unexpected database build")
    base, = re.findall(r"^FROM (\S+)", dockerfile.read_text(), flags=re.MULTILINE)
    if not re.fullmatch(r"postgres:16\.16-alpine3\.25@sha256:[a-f0-9]{64}", base):
        raise ValueError("Database base must be digest pinned")
    tag = "artex-reporting-db:audit-" + uuid.uuid4().hex
    override = root / "audit.json"
    override.write_text(json.dumps({"services": {"database": {"image": tag}}}))
    subprocess.run(compose + ["-f", str(override), "build", "--no-cache", "database"], env=env, check=True)
    try:
        image_id = subprocess.check_output(["docker", "image", "inspect", "--format", "{{.Id}}", tag],
                                           text=True).strip()
        version = subprocess.check_output(["docker", "run", "--rm", "--entrypoint", "postgres",
                                           "--network", "none", "--read-only", "--cap-drop", "ALL",
                                           tag, "--version"], text=True).strip()
        if version != "postgres (PostgreSQL) 16.16":
            raise ValueError("Unexpected PostgreSQL binary")
        report = scan("image", tag, root / "postgres.json")
        packages = validate_database(report, image_id, tag)
        return report, dict(image=service["image"], base=base, version=version,
                            os=report["Metadata"]["OS"], packages=packages,
                            scope="Alpine APK advisories exclude unfixed issues. "
                                  "Source-built PostgreSQL is version checked separately.")
    finally:
        subprocess.run(["docker", "image", "rm", tag], check=True)


def summarize(source, database, inputs, db_name):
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
                found.add(target if kind == "source" else db_name)
                packages += len(row["Packages"])
            for item in row.get("Vulnerabilities", []):
                level = item.get("Severity", "UNKNOWN")
                if level not in LEVELS:
                    raise ValueError("Invalid severity")
                counts[level] += 1
                alerts.append(dict(target=inputs.get(target, db_name), level=level,
                                   package=item["PkgName"], installed=item["InstalledVersion"],
                                   fix=item.get("FixedVersion", ""), advisory=item["VulnerabilityID"]))
    missing = (set(inputs) | {db_name}) - found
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
        db, details = database_scan(root)
        report = summarize(src, db, inputs, details["image"])
        report["database"] = details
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
        print("High or critical advisories will block release. See advisories.json.")


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("dest", type=Path)
    main(cli.parse_args().dest)
