#!/usr/bin/env python3
"""Check one ARTEX 2.0 Actions ZIP offline. Never unpack it or invoke Docker."""
import argparse
from hashlib import sha256
import io
import json
from pathlib import Path
import re
import stat
import struct
import zipfile
import zlib

LAYOUTS = {
    "dependency-audit": {"advisories.json"},
    "testing-coverage": {"index.html", "coverage.json", "coverage.md"},
    "panel-recovery-linux-amd64": {"artex-password-hash", "recover-panel.sh", "reset-password.sh", "recovery.json"},
}
MIB = 1024 * 1024
LIMIT = 8 * MIB
HEX = r"[a-f0-9]{64}"


class VerificationError(ValueError):
    """Safe diagnostic without untrusted archive contents."""


def require(condition, message):
    if not condition:
        raise VerificationError(message)


def unique(pairs):
    fields = dict(pairs)
    require(len(fields) == len(pairs), "Duplicate JSON field")
    return fields


def verify_revision(content, revision):
    data = json.loads(content.decode("utf-8"), object_pairs_hook=unique)
    require(isinstance(data, dict), "Expected JSON object")
    require(data.get("revision") == revision, "The file belongs to another commit")


def verify(path, revision, expected, kind=None):
    require(re.fullmatch("[0-9a-f]{40}", revision), "Use the full 40-character commit SHA")
    expected = expected.lower().removeprefix("sha256:")
    require(re.fullmatch(HEX, expected), "Use the SHA-256 from the matching Actions run")
    require(not path.is_symlink() and path.is_file(), "Expected a regular ZIP file")
    # Hash exactly the bytes that will be parsed. Never follow paths in the ZIP.
    with path.open("rb") as stream:
        raw = stream.read(LIMIT + 1)
    require(len(raw) <= LIMIT, "Archive exceeds the 8 MiB limit")
    require(sha256(raw).hexdigest() == expected, "ZIP checksum mismatch")
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        entries = archive.infolist()
        names = {item.filename for item in entries}
        require(len(names) == len(entries), "Duplicate ZIP entry")
        detected = next((key for key, files in LAYOUTS.items()
                         if names == files | {"SHA256SUMS"}), None)
        require(detected and (not kind or kind == detected), "Unexpected file list, type or revision")
        for item in entries:
            mode = stat.S_IFMT(item.external_attr >> 16)
            require(mode in (0, stat.S_IFREG) and item.orig_filename == item.filename and
                    not item.is_dir() and not (item.flag_bits & 1) and
                    item.compress_type in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED),
                    "Only plain, unencrypted files are allowed")
            limit = 4 if item.filename == "artex-password-hash" else 2
            require(0 < item.file_size <= limit * MIB, "Invalid member size")
        require(sum(item.file_size for item in entries) <= LIMIT, "Uncompressed payload too large")
        hashes = {}
        for name in names - {"SHA256SUMS"}:
            content = archive.read(name)
            hashes[name] = sha256(content).hexdigest()
            if name.endswith(".json"):
                verify_revision(content, revision)
            if name == "recovery.json":
                require(json.loads(content)["platform"] == "linux-amd64", "Unexpected recovery platform")
        listed = archive.read("SHA256SUMS").decode("ascii").splitlines()
        require(sorted(listed) == sorted(f"{h}  {n}" for n, h in hashes.items()),
                "Internal checksum manifest mismatch")
    return detected


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("zip", type=Path)
    parser.add_argument("--revision", required=True, help="Full commit SHA from GitHub Actions")
    parser.add_argument("--sha256", required=True, help="ZIP digest from the same run and attempt")
    parser.add_argument("--kind", choices=tuple(LAYOUTS), help="Require a specific artifact type")
    args = parser.parse_args(argv)
    try:
        kind = verify(args.zip, args.revision.lower(), args.sha256, args.kind)
    except (OSError, ValueError, TypeError, KeyError, RuntimeError, RecursionError, EOFError,
            zipfile.BadZipFile, struct.error, zlib.error) as exc:
        # Do not echo paths, archive contents or other untrusted input.
        reason = str(exc) if isinstance(exc, VerificationError) else "Invalid or unreadable archive"
        print(f"FAILED {reason}. Check the ZIP, commit and digest against the same Actions run.")
        return 1
    print(f"PASS {kind} ZIP digest, file list, checksums and revision {args.revision.lower()}")
    print("Integrity verified. Check the source and run independently before trusting any executable.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
