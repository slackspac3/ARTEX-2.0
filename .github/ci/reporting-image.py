"""Validate the disposable reporting test fixture. Do not export or publish it."""
import argparse
import base64
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import tempfile


def run(*args):
    subprocess.run(args, check=True)


def output(*args):
    return subprocess.check_output(args, text=True).strip()


def check_dependencies(container, tmp):
    binary = Path(tmp) / "reporting"
    run("docker", "cp", container + ":/reporting", str(binary))
    build = output("go", "version", "-m", str(binary)).splitlines()
    assert "go1." in build[0]
    checksums = set(Path("go.sum").read_text().splitlines())
    modules = []
    for line in build[1:]:
        fields = line.split()
        if not fields:
            continue
        assert fields[0] != "=>", "review replaced modules in the test fixture"
        if fields[0] == "dep":
            _, name, version, integrity = fields
            assert f"{name} {version} {integrity}" in checksums, name
            modules.append(dict(name=name, version=version, integrity=integrity))
    assert modules and any(m["name"] == "github.com/jackc/pgx/v5" for m in modules)
    packages = json.loads(Path("reporting/package-lock.json").read_bytes())["packages"]
    javascript = []
    for path, package in packages.items():
        if not path:
            continue
        name = path.split("node_modules/")[-1]
        assert package["resolved"].startswith("https://registry.npmjs.org/"), name
        integrity = package["integrity"]
        assert integrity.startswith("sha512-") and len(base64.b64decode(integrity[7:], validate=True)) == 64
        javascript.append(dict(name=name, version=package["version"], integrity=integrity,
                               optional=package.get("optional", False)))
    assert set(packages[""]["dependencies"]) <= {p["name"] for p in javascript}
    print(f"PASS {len(modules)} linked Go modules and {len(javascript)} frontend lock entries")


def main():
    argparse.ArgumentParser(description=__doc__).parse_args()
    revision = os.environ.get("GITHUB_SHA") or output("git", "rev-parse", "HEAD")
    assert re.fullmatch("[a-f0-9]{40}", revision)
    image = f"local/reporting-test:{revision[:12]}-{secrets.token_hex(6)}"
    run("docker", "build", "--platform", "linux/amd64", "--label",
        "org.opencontainers.image.revision=" + revision, "-t", image,
        "-f", "testing/fixtures/reporting/Dockerfile", ".")
    try:
        meta, = json.loads(output("docker", "image", "inspect", image))
        config = meta["Config"]
        assert (meta["Os"], meta["Architecture"]) == ("linux", "amd64")
        assert config["User"] == "65532:65532" and config["Entrypoint"] == ["/reporting"]
        assert config["Cmd"] == ["-check"]
        assert config["Labels"]["org.opencontainers.image.revision"] == revision
        assert config["Labels"]["org.opencontainers.image.title"] == "ARTEX 2.0 Reporting Test Fixture"
        cid = output("docker", "create", "--network", "none", "--read-only", "--cap-drop", "ALL",
                     "--security-opt", "no-new-privileges", image)
        try:
            with tempfile.TemporaryDirectory() as work:
                check_dependencies(cid, work)
        finally:
            run("docker", "rm", cid)
    finally:
        run("docker", "image", "rm", image)
    print("PASS reporting test fixture metadata and dependencies")


if __name__ == "__main__":
    main()
