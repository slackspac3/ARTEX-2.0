"""Exercise real Docker ignore rules against synthetic filenames only."""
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
)
PUBLIC = {"go.mod", "cmd/reporting/main.go", "reporting/index.html", "docs/package-maintenance.md"}
MODES = [
    ("Repository", ".", "Dockerfile", PUBLIC | {".env.example", "start.sh", "mark.sh"}),
    ("Reporting", ".", "reporting/Dockerfile", PUBLIC),
    ("Database", "reporting/postgres", "Dockerfile", {"start.sh", "mark.sh"}),
]


def verify(label, source, dockerfile, expected):
    # No live checkout, deployment paths, application Dockerfile or actual
    # credentials ever enter the build context. No network or registry needed.
    with tempfile.TemporaryDirectory(prefix="privacy-") as tmp:
        base = Path(tmp)
        context = base / "fixtures"
        destination = base / "output"
        private = {prefix + name for name in PRIVATE for prefix in ("", "nested/project/")}
        for name in private | PUBLIC | {"start.sh", "mark.sh", ".env.example"}:
            path = context / name
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_text("synthetic test data\n", encoding="ascii")
        (context / dockerfile).write_text("FROM scratch\nCOPY . /probe/\n", encoding="ascii")
        for name in (".dockerignore", dockerfile + ".dockerignore"):
            policy = ROOT / source / name
            if policy.is_file():
                (context / name).write_bytes(policy.read_bytes())
        subprocess.run(["docker", "build", "--network=none", "--no-cache", "-f", dockerfile,
                        "--output", "type=local,dest=../output", "."], cwd=context,
                       timeout=90, check=True)
        probe = destination / "probe"
        names = {p.relative_to(probe).as_posix() for p in probe.rglob("*") if p.is_file()}
        names -= {dockerfile, ".dockerignore", dockerfile + ".dockerignore"}
        if names != expected:
            raise ValueError(f"{label} build privacy failed. Unexpected {sorted(names - expected)}, "
                             f"missing controls {sorted(expected - names)}")
        print(f"PASS {label} excluded {len(private)} private paths and kept {len(expected)} controls")


if __name__ == "__main__":
    for mode in MODES:
        verify(*mode)
