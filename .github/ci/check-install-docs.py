"""Verify the documented installation contract without starting services."""
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile


def read(file):
    return Path(file).read_text(encoding="utf-8")


def check_project(mode, name, folder, port):
    env = dict(os.environ, ARTEX_REPORT_PORT=str(port), REPORTING_SECRETS_DIR=str(folder))
    result = subprocess.check_output(
        ["docker", "compose", "-f", name, "config", "--format", "json"], env=env)
    project = json.loads(result)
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
    assert database["image"] == "artex-reporting-db:16.16-alpine3.25"
    assert database["pull_policy"] == "never" and database["build"]["no_cache"]
    assert Path(database["build"]["context"]) == Path("reporting/postgres").resolve()
    assert "docker compose -f compose.reporting-managed.yml build --no-cache database" in guide
    assert "reporting-database-migration.md" in guide and "reporting-database-migration.md" in faq
    assert not services["database"].get("ports")
    assert project["networks"]["storage"]["internal"]


guide = read("reporting/README.md")
faq = read("docs/reporting-faq.md")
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
print("PASS preview and managed Compose configurations, account example and FAQ commands")
