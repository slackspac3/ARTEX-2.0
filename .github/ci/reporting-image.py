"""Build only the standalone reporting service and verify the installed payload."""
import argparse
import base64
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import tempfile
import time


def run(*args):
    subprocess.run(args, check=True)


def output(*args):
    return subprocess.check_output(args, text=True).strip()


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def save_json(name, data):
    (dest / name).write_text(json.dumps(data, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def inventory(container, tmp):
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
        assert fields[0] != "=>", "review replaced modules before shipping"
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
    save_json("reporting-dependencies.json", {
        "revision": revision, "tag": image, "image": image_id, "binarySHA256": digest(binary),
        "goVersion": build[0].split()[-1], "linkedGoModules": modules,
        "frontendLockIncludingOptionalBuildPackages": javascript,
    })
    print(f"PASS {len(modules)} linked Go modules and {len(javascript)} frontend lock entries")


def reload_archive():
    archive = dest / f"artex-reporting-{revision[:12]}-linux-amd64.tar.gz"
    with gzip.open(archive, "wb") as stream:
        with subprocess.Popen(["docker", "image", "save", image], stdout=subprocess.PIPE) as process:
            shutil.copyfileobj(process.stdout, stream)
            if process.wait():
                raise RuntimeError("docker image save failed")
    expected = digest(archive)
    run("docker", "image", "load", "-i", str(archive))
    assert output("docker", "image", "inspect", "--format", "{{.Id}}", image) == image_id
    assert expected == digest(archive)


def check_preview(container):
    run("docker", "start", container)
    for attempt in range(20):
        if subprocess.run(["docker", "exec", container, "/reporting", "-check"],
                          stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0:
            break
        time.sleep(1)
    else:
        raise RuntimeError("preview failed readiness")
    print("PASS archive reload, image identity and preview readiness")


parser = argparse.ArgumentParser()
parser.add_argument("mode", choices=["supply", "release"])
parser.add_argument("directory", type=Path)
args = parser.parse_args()
dest = args.directory.resolve()
dest.mkdir(parents=True, exist_ok=True)
if any(dest.iterdir()):
    parser.error("use an empty output directory")
revision = os.environ.get("GITHUB_SHA") or output("git", "rev-parse", "HEAD")
assert re.fullmatch("[a-f0-9]{40}", revision)
image = f"artex-reporting:verify-{revision[:12]}-{secrets.token_hex(4)}"
run("docker", "build", "--platform", "linux/amd64", "--label",
    "org.opencontainers.image.revision=" + revision, "-t", image, "-f", "reporting/Dockerfile", ".")
meta, = json.loads(output("docker", "image", "inspect", image))
config = meta["Config"]
assert (meta["Os"], meta["Architecture"]) == ("linux", "amd64")
assert config["User"] == "65532:65532" and config["Entrypoint"] == ["/reporting"]
assert config["Cmd"] == ["-mode", "preview"]
assert config["Labels"]["org.opencontainers.image.revision"] == revision
assert config["Labels"]["org.opencontainers.image.title"] == "ARTEX 2.0 Reporting"
image_id = meta["Id"]
if args.mode == "release":
    reload_archive()
cid = output("docker", "create", "--network", "none", "--read-only", "--cap-drop", "ALL",
             "--security-opt", "no-new-privileges", image)
try:
    with tempfile.TemporaryDirectory() as work:
        inventory(cid, work)
        if args.mode == "release":
            check_preview(cid)
finally:
    run("docker", "rm", "-f", cid)
if args.mode == "release":
    from sbom import generate
    generate(dest, revision)
manifest = dest / "SHA256SUMS"
manifest.write_text("".join(f"{digest(p)}  {p.name}\n" for p in sorted(dest.iterdir())), encoding="ascii")
for row in manifest.read_text().splitlines():
    checksum, filename = row.split("  ", 1)
    assert checksum == digest(dest / filename)
print("PASS reporting image metadata and SHA-256 manifest")
