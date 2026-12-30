"""Verify the documented installation contract without starting services."""
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

from audit import BUILDS, INTEGRATED_IMAGE, validate_recipe


def read(file):
    return Path(file).read_text(encoding="utf-8")


def render_project(folder, *files, port=8789):
    # Render only. Keep local .env settings and application credentials out of CI.
    empty = Path(folder) / "empty.env"
    empty.touch()
    keep = {"PATH", "HOME", "USERPROFILE", "SYSTEMROOT", "PROGRAMFILES", "PROGRAMDATA",
            "LOCALAPPDATA", "TEMP", "TMP", "DOCKER_CONFIG"}
    env = {key: value for key, value in os.environ.items() if key.upper() in keep}
    env.update(POSTGRES_PASSWORD="synthetic-config-only", ARTEX_RUNNER_TOKEN="synthetic-config-only",
               ARTEX_REPORT_PORT=str(port), REPORTING_SECRETS_DIR=str(folder))
    compose = ["docker", "compose", "--env-file", str(empty), "-p", "database-config-check"]
    for file in files:
        compose.extend(["-f", file])
    return json.loads(subprocess.check_output([*compose, "config", "--format", "json"], env=env))


def check_project(mode, name, folder, port):
    project = render_project(folder, name, port=port)
    services = project["services"]
    app = services["reports"]
    assert app["command"] == ["-mode", mode]
    assert app["read_only"] and app["cap_drop"] == ["ALL"]
    assert app["healthcheck"]["test"] == ["CMD", "/reporting", "-check"]
    binding, = app["ports"]
    assert binding["host_ip"] == "127.0.0.1" and binding["target"] == 8080
    assert str(binding["published"]) == str(port)
    if mode == "preview":
        assert set(services) == {"reports"} and not app.get("secrets")
        return
    expected = {"bootstrap_verifier", "accounts.json", "database_password", "postgres_admin"}
    assert set(project["secrets"]) == expected
    assert {s["source"] for s in app["secrets"]} == expected - {"postgres_admin"}
    for item in expected:
        assert Path(project["secrets"][item]["file"]).name == item
        assert f"\x60{item}\x60" in guide
    database = services["database"]
    validate_recipe("managed", database)
    assert database["image"] == "artex-reporting-db:16.16-alpine3.25"
    assert database["pull_policy"] == "never" and database["build"]["no_cache"]
    assert Path(database["build"]["context"]) == Path("reporting/postgres").resolve()
    assert "docker compose -f compose.reporting-managed.yml build --no-cache database" in guide
    assert "reporting-database-migration.md" in guide and "reporting-database-migration.md" in faq
    assert not services["database"].get("ports")
    assert project["networks"]["storage"]["internal"]


def check_database_variants(folder):
    for mode in ("integrated", "inline"):
        filename, name = BUILDS[mode]
        for overlay in ([], ["docker-compose.desktop.yml", "docker-compose.orbstack.yml"]):
            services = render_project(folder, filename, *overlay)["services"]
            database = services[name]
            validate_recipe(mode, database)
            assert database["environment"]["POSTGRES_HOST_AUTH_METHOD"] == "scram-sha-256"
            assert not database.get("ports")
            if overlay:
                init = services["artex-data-init"]
                assert init["image"] == database["image"] and init["pull_policy"] == "never"
                assert init["network_mode"] == "none" and not init.get("build")
                assert init["depends_on"][name]["condition"] == "service_healthy"

    # These are source contract checks. No cluster or interactive installer is used.
    values = read("deploy/helm/artex/values.yaml")
    postgres, = re.findall(r"^postgres:\n((?: .+\n|\n)+)", values, flags=re.MULTILINE)
    assert re.findall(r"^  image: (.+)$", postgres, flags=re.MULTILINE) == [INTEGRATED_IMAGE]
    assert re.findall(r"^  pullPolicy: (.+)$", postgres, flags=re.MULTILINE) == ["Never"]
    template = read("deploy/helm/artex/templates/postgres.yaml")
    assert "image: {{ .Values.postgres.image | quote }}" in template
    assert "imagePullPolicy: {{ .Values.postgres.pullPolicy }}" in template
    installer = read("install.sh")
    assert re.findall(r"^ +local pg_id pg_image=(.+)$", installer, flags=re.MULTILINE) == [INTEGRATED_IMAGE]
    assert 'docker build --no-cache --target patched -t "$pg_image" reporting/postgres' in installer
    assert '-v artex-pg:/var/lib/postgresql/data "$pg_image"' in installer


guide = read("reporting/README.md")
faq = read("docs/reporting-faq.md")
maintenance = read("docs/package-maintenance.md")
installation = read("INSTALL.md")
testing = read("docs/testing-coverage.md")
for heading in ("Privacy Checks", "Outstanding Verification"):
    assert f"## {heading}\n" in installation
for command, documents in (
    ('python3 -B scripts/check_private_files.py "PRIVATE_DIRECTORY"', (installation, maintenance)),
    ("python3 -B .github/ci/check-build-privacy.py --git-only", (installation, faq)),
    ('python3 -B scripts/verify_ci_download.py "PATH_TO_ZIP" --revision REVIEWED_COMMIT '
     '--sha256 ZIP_DIGEST --kind verified-reporting', (testing, maintenance)),
):
    assert all(command in document for document in documents), f"Review documented example: {command}"
    assert Path(command.split()[2]).is_file()
for kind in ("dependency-audit", "testing-coverage", "reporting-inventory", "verified-reporting"):
    assert all(f"`{kind}`" in text for text in (maintenance, testing))
assert "### What if the ZIP Check Fails?" in faq
print("PASS CLI and Docker privacy, ZIP verification and troubleshooting examples")
recipe = read("reporting/postgres/Dockerfile")
base, = re.findall(r"^FROM (postgres:[^@]+)@sha256:", recipe, flags=re.MULTILINE)
assert f"docker buildx imagetools inspect {base}" in maintenance, "Review the maintenance base image"
for package in ("busybox", "busybox-binsh", "ssl_client", "krb5-libs"):
    minimum, = re.findall(r"apk info -e '" + re.escape(package) + r">=([^']+)'", recipe)
    assert f"`{package}`" in maintenance and f"`{minimum}`" in maintenance, f"Review {package} minimum"
for document in ("docs/package-maintenance.md", "deploy/helm/artex/README.md"):
    assert f"`{INTEGRATED_IMAGE}`" in read(document), f"Review database tag in {document}"
assert "## Installation FAQ" in faq and "### What if a Docker Privacy Check Fails?" in faq
assert "docker compose -f compose.reporting.yml up -d --build --wait" in guide
assert "compose.reporting-managed.yml" in guide and "REPORTING_SECRETS_DIR" in guide
assert "ARTEX_REPORT_PORT" in guide and "127.0.0.1:8789" in guide
assert "docker compose -f compose.reporting.yml exec -T reports /reporting -check" in faq
assert "database pg_isready -U reports -d reports" in faq
assert "42P07" in faq and "HTTP 403" in faq and "HTTP 429" in faq
sample, = re.findall(r"```json\s*([\s\S]*?)```", guide)
config = json.loads(sample)
assert set(config) == {"workspace", "origin", "bootstrap_verifier_file",
                       "review_retention_days", "audit_retention_days"}
assert config["origin"] == "https://review.example"
assert config["bootstrap_verifier_file"] == "/run/secrets/bootstrap_verifier"
assert re.fullmatch("[a-z][a-z0-9-]{1,39}", config["workspace"])
assert 1 <= config["review_retention_days"] <= config["audit_retention_days"] <= 3650
with tempfile.TemporaryDirectory() as scratch:
    check_project("preview", "compose.reporting.yml", scratch, 8789)
    check_project("managed", "compose.reporting-managed.yml", scratch, 8790)
    check_database_variants(scratch)
print("PASS preview and managed Compose configurations, account example and FAQ commands")
print("PASS PostgreSQL recipes, OrbStack isolation, Helm preload defaults and installer image")
