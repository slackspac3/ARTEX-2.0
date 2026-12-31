"""Check Git and Docker ignore policies with isolated, synthetic files."""
import argparse
import os
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
PRIVATE = (
    ".env", ".env.local", ".env.production", ".npmrc", ".pgpass", ".ssh/id_ed25519",
    "jwt.key", "secret.key", "keys/local.key", "accounts.json", "setup.token",
    ".setup-example", "bootstrap_password", "bootstrap_verifier", "postgres_admin",
    "database_password", "secrets/secret.txt", "artex-db-test.sql.gz", "artex-data-test.tar.gz",
    "backups/demo.txt", "before-update.dump", "demo.sqlite", "demo.sqlite3",
    "demo.sqlite3-wal", "demo.db", "demo.db-shm", "demo.db-wal", "demo.db-journal",
    "private.pem", "test.p12", "config.json", "transcripts/example.json",
    "test.pfx", "test.jks", "login.kdbx", "id_ed25519", "id_rsa", "id_ecdsa",
    ".git-credentials", ".netrc", "_netrc", ".pypirc", ".aws/credentials",
    ".config/gh/hosts.yml", ".kube/config", ".docker/config.json", "pgpass.conf",
    ".envrc", "production.env", "credentials.json", "database.pgdump", "export.sql.gz",
    "accounts.json.bak", "setup.token~", "jwt.key.orig", "before-upgrade.backup",
    "secret.key.swp", "database_password.swo", "demo.sqlite-journal", "demo.sqlite3-shm",
    "compose.override.yml", "docker-compose.override.yml",
    "compose.override.yaml", "docker-compose.override.yaml",
)
PRIVATE_PATHS = {prefix + name for name in PRIVATE for prefix in ("", "nested/project/")}
PUBLIC = {"go.mod", "cmd/reporting/main.go", "reporting/index.html", "docs/package-maintenance.md",
          "db/migrations/assurance_accounts.sql"}
CONTROLS = PUBLIC | {".env.example", "start.sh", "mark.sh", "nested/project/guide.md"}
MODES = [
    ("Repository", ".", "Dockerfile", CONTROLS),
    ("Reporting Fixture", ".", "testing/fixtures/reporting/Dockerfile", PUBLIC),
    ("Database", "reporting/postgres", "Dockerfile", {"start.sh", "mark.sh"}),
]


def fixtures(context):
    for name in PRIVATE_PATHS | CONTROLS:
        path = context / name
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_text("synthetic test data\n", encoding="ascii")


def compare(label, names, expected):
    if expected is None:
        # Negative control. Without any policy every synthetic file must be visible.
        if names != PRIVATE_PATHS | CONTROLS:
            raise ValueError(f"{label} fixture has exclusions before the policy is applied")
        print(f"PASS {label} control exposed all {len(PRIVATE_PATHS)} synthetic private paths")
        return
    if names != expected:
        raise ValueError(f"{label} privacy failed. Unexpected {sorted(names - expected)}, "
                         f"missing controls {sorted(expected - names)}")
    print(f"PASS {label} excluded {len(PRIVATE_PATHS)} private paths and kept {len(expected)} controls")


def verify_git():
    # Never use a caller's worktree, index, templates, global exclusions or credentials.
    with tempfile.TemporaryDirectory(prefix="git-privacy-") as tmp:
        context = Path(tmp)
        env = {k: v for k, v in os.environ.items() if not k.upper().startswith("GIT_")}
        env.update(GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1")

        def git(*args):
            return subprocess.check_output(
                ["git", "-c", f"core.excludesFile={os.devnull}", *args],
                cwd=context, env=env, timeout=20,
            ).decode("utf-8")

        def visible():
            return set(git("ls-files", "--others", "--exclude-standard", "-z").split("\0")) - {""}

        git("init", "-q", "--template=", "--initial-branch=main")
        fixtures(context)
        compare("Git", visible(), None)
        (context / ".gitignore").write_bytes((ROOT / ".gitignore").read_bytes())
        compare("Git", visible() - {".gitignore"}, CONTROLS)


def verify_docker(label, source, dockerfile, expected):
    # No live checkout, deployment paths, application Dockerfile or actual
    # credentials ever enter the build context. No network or registry needed.
    with tempfile.TemporaryDirectory(prefix="privacy-") as tmp:
        base = Path(tmp)
        context = base / "fixtures"
        destination = base / "output"
        fixtures(context)
        (context / dockerfile).parent.mkdir(parents=True, exist_ok=True)
        (context / dockerfile).write_text("FROM scratch\nCOPY . /probe/\n", encoding="ascii")
        if source is not None:
            for name in (".dockerignore", dockerfile + ".dockerignore"):
                policy = ROOT / source / name
                if policy.is_file():
                    (context / name).parent.mkdir(parents=True, exist_ok=True)
                    (context / name).write_bytes(policy.read_bytes())
        subprocess.run(["docker", "build", "--network=none", "--no-cache", "-f", dockerfile,
                        "--output", "type=local,dest=../output", "."], cwd=context,
                       timeout=90, check=True)
        probe = destination / "probe"
        names = {p.relative_to(probe).as_posix() for p in probe.rglob("*") if p.is_file()}
        names -= {dockerfile, ".dockerignore", dockerfile + ".dockerignore"}
        compare(label, names, expected)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--git-only", action="store_true", help="check the Git fixture without Docker")
    args = parser.parse_args()
    verify_git()
    if not args.git_only:
        verify_docker("Docker", None, "Dockerfile", None)
        for mode in MODES:
            verify_docker(*mode)
