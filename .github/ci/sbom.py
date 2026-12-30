"""Produce a CycloneDX dependency inventory for the exact reporting release."""
import base64
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import quote


def sbom(data):
    components = []
    for dep in data["linkedGoModules"]:
        components.append({
            "type": "library", "name": dep["name"], "version": dep["version"],
            "purl": "pkg:golang/" + quote(dep["name"]) + "@" + quote(dep["version"]),
            "properties": [{"name": "artex:go:checksum", "value": dep["integrity"]}],
        })
    for dep in data["frontendLockIncludingOptionalBuildPackages"]:
        integrity = dep["integrity"].removeprefix("sha512-")
        checksum = base64.b64decode(integrity, validate=True).hex()
        if len(checksum) != 128:
            raise ValueError("Invalid npm SHA-512 digest")
        components.append({
            "type": "library", "name": dep["name"], "version": dep["version"],
            "purl": "pkg:npm/" + quote(dep["name"]) + "@" + quote(dep["version"]),
            "hashes": [{"alg": "SHA-512", "content": checksum}],
            "scope": "optional" if dep["optional"] else "required",
            "properties": [{"name": "artex:source", "value": "frontend lockfile"}],
        })
    return {"bomFormat": "CycloneDX", "specVersion": "1.6", "version": 1,
            "metadata": {"component": {"type": "application", "name": "ARTEX 2.0 Reporting",
                         "version": data["revision"], "hashes": [
                             {"alg": "SHA-256", "content": data["binarySHA256"]}]}},
            "components": components}


def generate(dest, revision):
    data = json.loads((dest / "reporting-dependencies.json").read_bytes())
    if data["revision"] != revision or not data["linkedGoModules"] or not data["frontendLockIncludingOptionalBuildPackages"]:
        raise ValueError("Missing or mismatched inventory")
    archive, = dest.glob("artex-reporting-*-linux-amd64.tar.gz")
    with archive.open("rb") as stream:
        sha = hashlib.file_digest(stream, "sha256").hexdigest()
    if not re.fullmatch("sha256:[0-9a-f]{64}", data["image"]):
        raise ValueError("Invalid image ID")
    provenance = dict(revision=revision, image=data["image"], artifact=archive.name, sha256=sha,
                      executableSHA256=data["binarySHA256"], goVersion=data["goVersion"],
                      dockerfileSHA256=hashlib.sha256(Path("reporting/Dockerfile").read_bytes()).hexdigest())
    for filename, content in [("reporting.cdx.json", sbom(data)), ("build-record.json", provenance)]:
        path = dest / filename
        path.write_text(json.dumps(content, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        if json.loads(path.read_bytes()) != content:
            raise ValueError("Invalid release evidence")
