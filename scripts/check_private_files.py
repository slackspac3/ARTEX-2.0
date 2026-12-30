#!/usr/bin/env python3
"""Read-only POSIX mode review of known ARTEX files in one explicit directory."""

import argparse
from contextlib import contextmanager
import errno
import os
from pathlib import Path
import stat


FILES = (
    ".env", "config.json", "setup.token", "jwt.key", "secret.key",
    "accounts.json", "bootstrap_password", "bootstrap_verifier",
    "database_password", "postgres_admin",
)
SUPPORTED = (
    os.name == "posix" and hasattr(os, "O_DIRECTORY") and hasattr(os, "O_NOFOLLOW")
    and os.open in os.supports_dir_fd and os.stat in os.supports_dir_fd
    and os.stat in os.supports_follow_symlinks
)


@contextmanager
def directory_handle(path):
    # Open each component individually. O_NOFOLLOW on the entire path alone
    # would still follow links in ancestor directories.
    flags = getattr(os, "O_PATH", os.O_RDONLY) | os.O_DIRECTORY | os.O_NOFOLLOW
    fd = os.open(path.anchor or ".", flags)
    try:
        for part in path.parts[1 if path.anchor else 0:]:
            child = os.open(part, flags, dir_fd=fd)
            os.close(fd)
            fd = child
        yield fd
    finally:
        os.close(fd)


def file_issue(info):
    if not stat.S_ISREG(info.st_mode):
        return "link or non-regular file"
    if info.st_nlink != 1:
        return "multiple hard links or unknown link count"
    if stat.S_IMODE(info.st_mode) not in (0o400, 0o600):
        return "mode outside 0400 or 0600"
    return None


def review(fd):
    needs_review = stat.S_IMODE(os.fstat(fd).st_mode) not in (0o500, 0o700)
    if needs_review:
        print("REVIEW directory mode outside 0500 or 0700")
    incomplete = False
    checked = 0
    for name in FILES:
        try:
            info = os.stat(name, dir_fd=fd, follow_symlinks=False)
        except FileNotFoundError:
            print(f"ABSENT {name}")
            continue
        except OSError:
            print(f"INCOMPLETE {name} metadata unavailable")
            incomplete = True
            continue
        checked += 1
        issue = file_issue(info)
        if issue:
            print(f"REVIEW {name} ({issue})")
            needs_review = True
        else:
            print(f"PASS {name} mode and file type")
    if not checked or incomplete:
        print("INCOMPLETE no matching files or some metadata was unavailable")
        return 2
    print(f"Checked {checked} recognized entries. Confirm expected files separately.")
    return 1 if needs_review else 0


def main(argv=None):
    parser = argparse.ArgumentParser(
        description=__doc__,
        epilog="Exit 0 passes the mode checks, 1 needs review, 2 is incomplete or unsupported.",
    )
    parser.add_argument("directory", help="Check known filenames here without recursion")
    args = parser.parse_args(argv)
    print("Metadata only. Review ownership, ACLs and container access separately.")
    if not SUPPORTED:
        print("INCOMPLETE this platform lacks the required POSIX metadata checks")
        return 2
    if not args.directory:
        print("INCOMPLETE specify a directory")
        return 2
    try:
        with directory_handle(Path(args.directory)) as fd:
            return review(fd)
    except OSError as exc:
        if exc.errno in (errno.ELOOP, errno.ENOTDIR):
            print("REVIEW directory path contains a link or non-directory")
            return 1
        print("INCOMPLETE directory metadata unavailable")
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
