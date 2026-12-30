"""Exercise only the PostgreSQL service with disposable, networkless databases."""
import argparse
from contextlib import ExitStack
import json
import os
import re
import secrets
import subprocess


# The original, unmodified Alpine image is a compatibility fixture only.
ORIGINAL = ("postgres:16.16-alpine3.25@sha256:"
            "e7642ac3e515e24afb33f63eb6a21f3326e4c0ae6110129f5ef206ee48502c93")


def docker(*args, env=None):
    return subprocess.check_output(["docker", *args], env=env, text=True, timeout=180).strip()


def sql(cid, statement):
    return docker("exec", cid, "psql", "-XqAtw", "-U", "postgres", "-d", "postgres",
                  "-v", "ON_ERROR_STOP=1", "-c", statement)


def ready(cid):
    # Wait past the temporary Unix-socket-only bootstrap server.
    docker("exec", cid, "sh", "-ec", """
        for attempt in $(seq 1 90); do
            pg_isready -q -h 127.0.0.1 -U postgres -d postgres && exit 0
            sleep 1
        done
        exit 1
    """)
    if sql(cid, "SHOW server_version_num") != "160016":
        raise RuntimeError("Expected a running PostgreSQL 16.16 server")
    docker("exec", cid, "sh", "-ec", r"""
        test "$(cat "$PGDATA/PG_VERSION")" = 16
        test ! -e "$PGDATA/.artex-alpine16"
        grep -q '^3\.25\.' /etc/alpine-release
    """)


def start(stack, image, source=None):
    # Only a stopped fixture created below may supply storage. The stock
    # PostgreSQL entrypoint owns initialization. No ports or host paths.
    volume = (["--volumes-from", source] if source else
              ["--mount", "type=volume,target=/var/lib/postgresql/data"])
    cid = docker("create", "--pull", "missing" if image == ORIGINAL else "never",
                 "--network", "none", "--security-opt", "no-new-privileges",
                 *volume, "--env", "POSTGRES_PASSWORD", "--env", "POSTGRES_HOST_AUTH_METHOD=scram-sha-256",
                 image, env=dict(os.environ, POSTGRES_PASSWORD=secrets.token_hex(32)))
    if not re.fullmatch("[0-9a-f]{64}", cid):
        raise RuntimeError("Unexpected container ID")
    stack.callback(docker, "rm", "--force", "--volumes", cid)
    docker("start", cid)
    ready(cid)
    return cid


def verify(tag):
    image, = json.loads(docker("image", "inspect", "--", tag))
    config = image["Config"]
    if config["Entrypoint"] != ["docker-entrypoint.sh"] or config["Cmd"] != ["postgres"]:
        raise RuntimeError("Expected the upstream PostgreSQL entrypoint and command")
    # Run the inspected ID, even if another build moves the local tag.
    candidate = image["Id"]
    with ExitStack() as stack:
        fresh = start(stack, candidate)
        print(docker("exec", fresh, "sh", "-ec", """
            for package in busybox busybox-binsh ssl_client; do
                apk info -ve "$package>=1.38.0-r13" || {
                    echo "Missing or outdated package: $package (requires 1.38.0-r13 or later)" >&2
                    exit 1
                }
            done
        """))
        sql(fresh, "CREATE TABLE proof (id int PRIMARY KEY); INSERT INTO proof VALUES (17)")
        docker("restart", fresh)
        ready(fresh)
        if sql(fresh, "SELECT id FROM proof") != "17":
            raise RuntimeError("Fresh database lost its test row after restart")
        print("PASS PostgreSQL 16.16, patched BusyBox packages, clean initialization and restart")

    with ExitStack() as stack:
        original = start(stack, ORIGINAL)
        sql(original, "CREATE TABLE proof (id int PRIMARY KEY); INSERT INTO proof VALUES (23)")
        docker("stop", original)
        upgraded = start(stack, candidate, original)
        sql(upgraded, "INSERT INTO proof VALUES (24)")
        if sql(upgraded, "SELECT id FROM proof ORDER BY id").splitlines() != ["23", "24"]:
            raise RuntimeError("Image update failed to preserve existing database contents")
        print("PASS unmarked Alpine PostgreSQL 16.16 volume reuse, existing rows and new writes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", help="Local patched PostgreSQL image tag")
    verify(parser.parse_args().image)
