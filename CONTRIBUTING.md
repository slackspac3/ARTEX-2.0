# Contributing to ARTEX 2.0

Use the [weekly maintenance register](docs/upstream-maintenance.md) for upstream changes. Include a regression test and update the affected guides, FAQ and verification limits. Check the three permitted CI archives and keep local accounts independent from corporate identity services.

## Installation Documentation

For [authorisation changes](docs/authorization-audit-review.md), include negative cases for service limits, legacy denials and mixed batches. Exercise upgrades and reopening against disposable data. Verify request, response and commit records independently, including failed inserts and a cancelled response. Keep the [FAQ](docs/reporting-faq.md#authorisation-and-audit-questions) and generated help checks aligned.

Keep the [seven decision checks](docs/fork-differences.md#third-priority-review), [audit findings](docs/authorization-audit-review.md), [AI Governance definitions](docs/ai-governance.md) and [verification guide](docs/reporting-verification.md#evidence-and-governance-checks) aligned. Use only disposable stores for rotation and rollback tests. Check the difference between unknown and zero in archived and billing data.

Keep the CLI and Docker status in [installation-status.json](docs/installation-status.json). Update the English, German, Indonesian, Japanese, Russian and Simplified Chinese entries together. A claim about a completed installation needs evidence for that path, revision and platform. A reporting check only covers its own component.

Keep [Privacy Checks](INSTALL.md#privacy-checks), [Outstanding Verification](INSTALL.md#outstanding-verification), the [FAQ](docs/reporting-faq.md#installation-faq) and [download instructions](docs/testing-coverage.md#verify-the-downloads) aligned with the helper scripts. Test ignore rules only with synthetic names. Run `python3 -B .github/ci/check-build-privacy.py --git-only` for Git alone or omit `--git-only` to include Docker. Update the ZIP checker and regression fixtures whenever artifact layouts change.

Run these checks from the repository root after editing the status. The first command rewrites only the marked blocks. Review the diff and commit the generated changes with the source.

```sh
python3 -B .github/ci/installation_docs.py --write
python3 -B .github/ci/installation_docs.py
python3 -B scripts/check-fork-guides.py
python3 -B -m unittest discover -s .github/ci -p 'test_*.py'
```

The read-only checks run on pull requests to main, pushes to main, version tags, manual CI runs and the nightly schedule. They detect inconsistent status text, missing translations, unexpected uploads or retired Docker references and broken local links. They cannot establish that a manual procedure is accurate. Review the [installation FAQ](docs/reporting-faq.md#installation-faq), security notes, affected examples, translations and packaged help whenever the behaviour changes.

The exclusion check copies ignore rules into temporary directories and tests fictional filenames. Avoid placing secrets in the checkout even when an ignore rule exists. A passing test covers the named cases only.

[Package Maintenance](docs/package-maintenance.md) covers patch review, image verification, backups and rollback. Keep the shared patched stage, the inline recipe and the minimum-version checks aligned. The panel and the reporting test fixture read the same Markdown at build time. Keep headings in Title Case. Use `sh` and `powershell` fences for copyable commands and update the UI tests when headings change.

## Reporting Changes

When changing the database base, package constraints or manifests, update [Dependency Remediation](docs/dependency-remediation.md), verify the image digest and supported PostgreSQL version, then run `node testing/release/postgres/migrate.mjs` and `node reporting/test-install.mjs --recovery` in a disposable Docker environment. Keep the [migration guide](docs/reporting-database-migration.md) aligned with both checks. The audit must retain complete package lists and all severities. A critical or high occurrence fails the dependency audit.

The Next.js app and reporting test fixture share the editor under `web/src/app/assurance/engagements`. Follow the [reporting verification guide](docs/reporting-verification.md). Keep the projection of client fields explicit in Go. Include tests for private data exclusion, stale versions and different signing identities. Update the [integrated workspace guide](reporting/README.md#integrated-workspaces), [workspace guide](docs/red-team-workspaces.md) and [FAQ](docs/reporting-faq.md) together when behavior changes.

Changes to [local accounts](docs/local-accounts.md) must preserve role separation, workspace isolation, session revocation and previous contributions. Use the [account acceptance tests](docs/reporting-verification.md#account-acceptance) with disposable data. Never commit bootstrap files, passwords or session cookies.

For [version 2 reporting](docs/assessment-review.md), test both the original single timeline and the upgraded draft. Use overlapping response times and an internal-only acknowledgment. Verify that the TypeScript preview and Go export agree on visible records, response IDs, objective references and follow-up evidence. Keep review checks local and exercise data fictional.

The optional [Codex specialist roles](https://developers.openai.com/codex/subagents) are project scoped. Ask for `reporting_evidence` to review timing and service coverage, `reporting_persistence` to check storage and release boundaries, and `reporting_quality` to review wording, retests and print output. They operate during assigned development work. They are separate from the six local product checks.

For a repeat defect, keep a minimal fictional regression case alongside the related test. Update the relevant role's instructions in `.codex/agents/` only when the failure demonstrates a reusable review step. Never put client material in these files. The disposable fixture checks help routes, links and section references. Its image and configuration are test inputs only. Keep installer files and reporting image uploads out of the CI downloads.

Update [Fork Differences](docs/fork-differences.md), the README, the change log and the relevant installation, setup, troubleshooting and verification guides with each user-visible change. Record upgrades and rollback steps for any data change. Check named controls against the rendered interface, including accessible names. Run the document checks and disposable fixture tests before merging.

[English](CONTRIBUTING.md) · [Deutsch](CONTRIBUTING.de.md) · [日本語](CONTRIBUTING.ja.md) · [Русский](CONTRIBUTING.ru.md) · [简体中文](CONTRIBUTING.zh-CN.md)

## First contribution

- **Share feedback.** Check [open issues](https://github.com/BaaRai/ARTEX/issues) for the same problem or proposal and add any new details there. For a new idea, explain what you were trying to do and what would make it easier.
- **Report a problem.** Include a short reproduction and the relevant environment. For a UI issue, a sanitized screenshot and the browser version can help. Remove credentials, private URLs, and sensitive task data before posting.
- **Report a security issue.** Do not open a public issue for a vulnerability; follow [SECURITY.md](SECURITY.md) to report it privately.
- **Send a small change.** A documentation correction or a focused UI improvement is a good place to start. Check [open pull requests](https://github.com/BaaRai/ARTEX/pulls) for overlapping work and refer to the relevant issue in your PR so readers can find the discussion.

## Pull requests

- **At most 7 open pull requests per contributor.** The repository enforces this with GitHub's pull request creation limit, drafts included: when you reach it, close or merge one before opening another. Review is manual, one change at a time, so a larger batch makes the queue unmanageable and slows everyone down, including you. If you have more changes queued, open one issue that lists them and wait for the current ones to be reviewed.
- **One focused change per PR.** If a change has independent parts, split it into a small number of PRs and say in each description what the other parts depend on.
- **Keep each PR reviewable.** Split independent parts and say in each description what the other parts depend on. Aim for one coherent change per PR, not an arbitrary line count. A large mechanical change (localization files, documentation, generated code, test fixtures) is fine when a key-parity check, a schema check or a test verifies it; say how you verified it. If a PR is too large to review or audit reliably, it is parked with the `feature` label and we ask you to split it by subsystem. The PR is the unit of review, not the unit of the feature.
- **Security, concurrency and database changes stay small.** They are reviewed line by line, with an automated audit pass before merge; split early and keep the risky part isolated.
- **Every PR gets a first answer.** A parked PR stays open; address the split request and ask for review again. Duplicate or superseded PRs are closed with the reason and the number of the PR that replaces them.
- **First come, first served on overlapping work.** When two or more PRs address the same issue or the same fix, the earliest one gets the first chance. Post the review findings on that PR and give its author time to address them. Merge a later duplicate, or open a maintainer-side replacement, only if the earlier PR is abandoned or cannot be fixed. When you replace it, say so in the closing comment and credit the original author.
- **Describe the change.** State the problem, the behavior change and what you tested. A pull request with no description is a request for changes.
- **Keep "Allow edits by maintainers" enabled.** Leave the maintainer-edit checkbox checked on pull requests from personal forks so maintainers can resolve small conflicts or apply minor polish fixes directly on your branch without extra back-and-forth.
- **Do not edit `CHANGELOG.md`.** Maintainers update the changelog at release time; leaving `CHANGELOG.md` untouched avoids unnecessary merge conflicts while `main` moves quickly.
- **Provider support stays generic.** Any OpenAI- or Anthropic-compatible endpoint works through a model profile; provider convenience goes in as a neutral preset (name and base URL) or a docs recipe, with no vendor logos, promotional codes, baked vendor endpoints, or vendor-specific environment variables. A new wire format needs a schema migration, a profile save/load test, and a live connection test.

## Automated Checks for This Fork

The [fork workflow](.github/workflows/artex-ci.yml) runs on pull requests and pushes to `main`, tags matching `v*`, nightly and on request. The [Release Readiness Dashboard](docs/testing-coverage.md) records component checks and outstanding evidence. CI distributes only a dependency audit and a testing coverage ZIP. The manual accessibility check reads review issues.

See the [verification matrix](docs/reporting-verification.md#automated-checks) and [coverage limits](docs/reporting-verification.md#coverage-and-limitations). The main database runs are non-root. A separate isolated process checks Linux permissions as container root with limited capabilities. It has no host checkout, writable host directory or Docker socket. Use disposable data only.

The separate [Upstream CI](.github/workflows/ci.yml) workflow is manual in this fork. Automated checks do not publish releases or answer issues.

### Reproduce the Fork Checks

Use [Reproduce a Failure](docs/testing-coverage.md#reproduce-a-failure) for the additional installation modes. Run `python3 -B -m unittest discover -s .github/ci -p 'test_*.py'` to test the evidence rules. Check each new job in both the workflow dependencies and dashboard collection tests. Never substitute simulated results for live or human evidence.

Use a clean checkout on Linux with Bash, Docker, Node 24, Python 3.11 or newer and the Go version from `go.mod`. Run from the repository root. The browser test image includes Chromium. It is separate from the application image. The compiler outputs go in a new temporary directory.

```sh
set -eu
python3 scripts/check-fork-guides.py
node --test "extension/test/*.test.mjs"
(
  cd web
  npm ci --ignore-scripts
  npm run check -- --error-on-warnings scripts/verify-built-ui.mjs scripts/verify-panel-account.mjs
  node scripts/check-i18n.mjs
  node scripts/run-tests.mjs
  npm run build:static
)
build_dir=$(mktemp -d)
docker build -t local/pg-test:ci .github/ci
docker build --target browser -t local/panel-test:ci .github/ci
bash .github/ci/run-suite.sh ui
CGO_ENABLED=0 go test -mod=readonly -tags panelbrowser -c -o "$build_dir/panel.test" ./server
chmod 755 "$build_dir/panel.test"
bash .github/ci/run-suite.sh panel "$build_dir/panel.test"
for package in server db internal/assurance; do
  suite=${package##*/}
  CGO_ENABLED=0 go test -mod=readonly -c -o "$build_dir/$suite.test" "./$package"
  chmod 755 "$build_dir/$suite.test"
  bash .github/ci/run-suite.sh "$suite" "$build_dir/$suite.test"
done
bash .github/ci/run-suite.sh permissions "$build_dir/server.test"
node reporting/test-install.mjs
```

Follow [Reproduce a Failure](docs/testing-coverage.md#reproduce-a-failure) for authentication, restore, review, accessibility and browser checks. Use the disposable CI runner for the isolated notification fixtures. Keep the dashboard definitions, workflow dependency list and [test matrix](docs/testing-coverage.md#read-the-results) aligned. Run `python3 -B .github/ci/test_dashboard.py` after changes. The artifact tests use Python 3.11 or later.

The [database fixture notes](docs/go-test-isolation.md#database-upgrade-fixtures) explain how upgrade tests simulate older installations without changing published migrations.

The [workflow](.github/workflows/artex-ci.yml) also lists report tests, vet and race checks. The test containers exit after each run. Remove only the four test binaries and the temporary directory you created when finished. Do not point the tests at an installed database or attach a Docker socket to the test containers.

## Checking the Web App

Use Node 24 and run `bash scripts/verify.sh --web-only --keep-going` from the
repository root. This checks TypeScript and runs the web tests. The summary
shows how to rerun each failed step. Omit `--keep-going` to stop at the
first failed step or pre-test validator.

[ARTEX 2.0 CI](.github/workflows/artex-ci.yml) and `scripts/verify.sh` both use `web/scripts/run-tests.mjs`, which
automatically discovers all `test:*` scripts in `web/package.json`. From
`web/`, run `node scripts/run-tests.mjs` to run just the web tests in
parallel, or `npm run test:i18n` to rerun a single suite, for example.

Add `--full` for Biome and the static build. Use a checkout with LF line
endings for Biome and a POSIX shell for the static build. To reproduce a
clean CI install, run `(cd web && npm ci --ignore-scripts)` first. The verifier reuses an
existing `web/node_modules` unless the lockfile is newer.

On memory-constrained hosts (< 4 GiB RAM), cap build workers with
`NEXT_BUILD_CPUS=1 npm run build:static` in `web/`.

From the repository root, run `bash scripts/test-verify.sh` to check that
the verifier and CI use the same commands. This neither installs dependencies
nor runs the web tests.

## Checking Go dependencies

The database checks use the Go version in `go.mod`. The manual upstream workflow and
`scripts/verify.sh --go-only` run `go mod tidy -diff` to report stale module
files and `go mod verify` to check the downloaded module cache for changes.
If the first check shows a diff, run `go mod tidy` with the project's Go version
and review the changes to `go.mod` and `go.sum` together. If every line of
`go.sum` shows up as changed in an existing Windows checkout, save it with LF
line endings and repeat the check.

In Git Bash or WSL, `scripts/verify.sh` tries `go.exe` if `go` is missing
from `PATH` and `gofmt.exe` if `gofmt` is missing. To override either choice,
set `GO_CMD` or `GOFMT_CMD` to an executable name or path without arguments.
For example, to select the Windows tools explicitly:

```bash
GO_CMD=go.exe GOFMT_CMD=gofmt.exe bash scripts/verify.sh --go-only
```

## Updating Docker image pins

The Dockerfile and the PostgreSQL service in `docker-compose.yml` use a readable tag followed
by a digest. Review these pins regularly for upstream security updates. When refreshing a pin,
run `docker buildx imagetools inspect <image>:<tag>` and use the top-level index digest. Check
that the index includes `linux/amd64` and `linux/arm64` before proposing the update. Record the
old and new digests in the PR so reviewers can verify the change.

## Issues

- One problem per issue. Include the version or commit, what you ran and what you expected.

## Security

- Do not open a public issue for a vulnerability in ARTEX 2.0 itself. Follow the [private reporting instructions](SECURITY.md#reporting-a-vulnerability).
