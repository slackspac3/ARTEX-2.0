"""Rehearse the published preview commands with a disposable Compose project."""
import os
from pathlib import Path
import secrets
import socket
import subprocess
import urllib.request


def main():
    prefix = "docker compose -f compose.reporting.yml "
    guide = Path("reporting/README.md").read_text(encoding="utf-8")
    excerpt = guide.split("## Quick Preview\n", 1)[1].split("### Use a Prebuilt Archive", 1)[0]
    commands = [line[len(prefix):] for line in excerpt.splitlines() if line.startswith(prefix)]
    allowed = ["config --quiet", "up -d --build --wait", "ps", "exec -T reports /reporting -check", "down"]
    if commands != allowed:
        raise SystemExit("Review the changed preview commands before executing them")
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    env = dict(os.environ, COMPOSE_PROJECT_NAME="guide" + secrets.token_hex(6), ARTEX_REPORT_PORT=str(port))

    tag = "artex-reporting:" + env["COMPOSE_PROJECT_NAME"]
    env["ARTEX_PREVIEW_IMAGE"] = tag

    def run(command):
        subprocess.run([*prefix.split(), *command.split()], env=env, check=True, timeout=900)

    run(allowed[0])
    try:
        for step in allowed[1:-1]:
            run(step)
        url = f"http://127.0.0.1:{port}/"
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(url, timeout=5) as response:
            if response.geturl() != url or b"ARTEX 2.0" not in response.read():
                raise RuntimeError("Unexpected preview page")
        subprocess.run(["node", "reporting/verify-help.mjs"], env=env, check=True)
    finally:
        run(allowed[-1])
        subprocess.run(["docker", "image", "rm", tag], check=True)
    print("Passed documented Docker preview startup, readiness, packaged guides and teardown.")


if __name__ == "__main__":
    main()
