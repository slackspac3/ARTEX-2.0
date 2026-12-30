# Install ARTEX 2.0

## Installation Scope

[artex-install-status-begin]: #

ARTEX 2.0 has two intended installation paths for the same application. Neither has a verified end-to-end installation for this fork.

| Path | Intended Experience | Full Installation |
| --- | --- | --- |
| CLI | The application runs directly on the host. The operator manages the local requirements. | Unverified |
| Docker | The packaged application and its required services run together. The host supplies the container runtime. | Unverified |

`verified-reporting-<attempt>` · The Docker archive covers standalone reporting only. Full ARTEX 2.0 installation remains unverified. [Installation FAQ](docs/reporting-faq.md#installation-faq)

[artex-install-status-end]: #

### What the Available Checks Cover

| Evidence | Scope |
| --- | --- |
| Reporting Archive | The signed manifest on eligible runs identifies the Linux AMD64 reporting image, inventory, SBOM and build record. The main panel and PostgreSQL are outside that archive. |
| PostgreSQL Builds | The database tests cover initialization, persistence and package versions. |
| Docker Build Privacy | CI checks whether selected credential, database and backup filenames are excluded from three build contexts using fictional files. It never reads real user secrets. |
| Upstream Packages | Registry references under `ghcr.io/baarai/` identify upstream software. They do not identify releases of this fork. |

A Docker command typed in a terminal is still part of the Docker path. The difference is where the application runs and who supplies its dependencies. The reporting preview and managed reporting are configurations of one component. See [How to Read Skips](docs/reporting-verification.md#how-to-read-skips) for CI limits.

[Package Maintenance](docs/package-maintenance.md) covers patch review, image verification, backups and rollback. The integrated database now builds locally. The standalone GHCR Compose file requires Compose 2.17+ and BuildKit. Release and registry references inherited from upstream describe upstream images. This fork provides standalone reporting artifacts through Actions.

## Privacy Checks

Keep secrets, private records and backups outside the checkout. The checks below use Python 3.10 or later from the repository root. They do not install ARTEX or require an API key.

### Check Local Files

On a supported POSIX host, replace `PRIVATE_DIRECTORY` with the dedicated directory you want to review. Do not pass a password, token or filename. No file contents are read or changed.

```sh
python3 -B scripts/check_private_files.py "PRIVATE_DIRECTORY"
```

The check looks directly inside that one directory for `.env`, `config.json`, `setup.token`, `jwt.key`, `secret.key`, `accounts.json`, `bootstrap_password`, `bootstrap_verifier`, `database_password` and `postgres_admin`. It checks each directory component for symlinks. Its conservative benchmark is mode `0500` or `0700` for the selected directory and `0400` or `0600` for regular files with a single link.

| Exit Code | Meaning | Next Step |
| --- | --- | --- |
| 0 | At least one known entry passed and no issues were detected. | Check that all expected files exist. An optional file marked ABSENT is allowed. |
| 1 | A mode, path, link or file type needs review. | Check the intended owner and service access before making changes. Avoid blanket permission changes. |
| 2 | Unsupported platform, no known files, invalid arguments or incomplete inspection. | Check the path and access. An incomplete check takes precedence over file warnings. |

Review ownership, inherited permissions, access control lists and container identities separately. On Windows, inspect Effective Access in the folder's Advanced Security Settings for the intended user and service accounts. A successful Linux fixture says nothing about those permissions.

### Check Git and Docker Exclusions

The first command needs Git. The second adds Docker with BuildKit. Both commands create temporary fictional files and check which names remain visible. Neither sends your project or private directory to the builder.

```sh
python3 -B .github/ci/check-build-privacy.py --git-only
python3 -B .github/ci/check-build-privacy.py
```

Unprotected fixtures must expose the synthetic names. With the policies in place, private names must disappear and expected public files must remain. The Docker checks cover the repository, reporting and database contexts using empty scratch images. Ignore rules cannot inspect contents, prevent a forced Git addition, remove tracked files or repair published history. Follow the [Installation FAQ](docs/reporting-faq.md#installation-faq) if a check fails.

## Outstanding Verification

| Intended Path | What Has Evidence | What Still Needs Evidence |
| --- | --- | --- |
| CLI | File metadata helper, synthetic Git exclusions and selected panel tests | A clean host installation with all required dependencies, first use, retained settings after restart and upgrade, rollback and removal. Native Windows ACLs require a separate review. |
| Docker | Synthetic build contexts, PostgreSQL checks and a separate reporting installation | A single full application distribution with all required dependencies, clean first use, persisted state after recreation, upgrade, rollback and parity with the CLI. The reporting ZIP excludes the panel and database. |

The dashboard shows these as two separate untested areas. Neither has a full end-to-end run. The [CI download checks](docs/testing-coverage.md#verify-the-downloads) verify files from a specific run. They do not create a fork release or registry package. Separate evidence is still needed for live integrations, human accessibility, physical devices, operational environments, production recovery and dependencies outside the [audit scope](docs/dependency-remediation.md). See [What Remains Untested](docs/testing-coverage.md#what-remains-untested).

## Reporting Workspaces

For reporting only, choose [Quick Preview](reporting/README.md#quick-preview) for fictional examples or [Managed Docker](reporting/README.md#managed-docker) to save and approve reports. The standalone editor needs neither a full ARTEX 2.0 installation nor an LLM key. Existing installations can use [Integrated Workspaces](reporting/README.md#integrated-workspaces). Keep the web and API builds on the same revision.

[Managed Docker](reporting/README.md#4-start-and-verify) builds its database locally from the pinned PostgreSQL 16.16 Alpine base and signed OS updates. The reporting archive contains the application image only. Existing Debian installations must [restore to a fresh project](docs/reporting-database-migration.md) before switching. Review the [audit boundary](docs/dependency-remediation.md) for other installation modes.

Managed reporting has [separate local accounts](docs/local-accounts.md). On a fresh workspace, use the one-time reporting code to set the password for `admin`, then create distinct Reviewer and Publisher accounts. Verify a backup and rehearse the planned transition on an isolated copy before converting a database with an external binding.

To check the [version 2 reporting profiles](docs/assessment-review.md), choose Infrastructure & OT Example in the preview. In Joint Debrief, switch between All Evidence and Client Evidence. The facilities acknowledgment remains unverified and the provisional receipt disappears from the client view. See the [FAQ](docs/reporting-faq.md) and [verification checklist](docs/reporting-verification.md).

To rehearse standalone reporting before installation, run `node reporting/test-install.mjs` from the source root with Node 24 and Docker Compose. The [Fresh Installation Check](docs/reporting-verification.md#fresh-installation-check) uses separate projects and temporary credentials, then removes the test database. Verify your real HTTPS proxy separately.

### Interpreting CI Before Installation

Check the [release manifest and provenance](docs/testing-coverage.md#verify-the-downloads). Keep the build record, SBOM, matching audit and acceptance notes. A passing preview does not establish production readiness.

For a tested standalone image, select the matching commit in the [Release Readiness Dashboard](docs/testing-coverage.md). [Check the ZIP before extraction](docs/testing-coverage.md#verify-the-downloads), verify the signed manifest, then follow [Use a Prebuilt Archive](reporting/README.md#use-a-prebuilt-archive). Keep the matching Compose files. An existing installation needs its own tested backup.

The [verification guide](docs/reporting-verification.md#automated-checks) distinguishes the account browser test, synthetic interface tests and fresh reporting installation. A green result does not validate the complete panel image, your TLS configuration or an upgrade from existing records. Check the [remaining gaps](docs/reporting-verification.md#coverage-and-limitations) against your deployment plan.

## Full Application Documentation

The following sections describe the existing application source and inherited installation paths. The verified reporting archive does not supply this application.

[English](INSTALL.md) · [Bahasa Indonesia](INSTALL.id.md) · [Deutsch](INSTALL.de.md) · [日本語](INSTALL.ja.md) · [Русский](INSTALL.ru.md)

ARTEX 2.0 is self-hosted. The repository includes a Docker Compose definition for the application, PostgreSQL and supporting services. You need an LLM API key for exploration, but the console starts without one and you can
add it later in the UI.

| Inherited Method | Requirements | Original Use Case |
| --- | --- | --- |
| One-click script | Docker with Compose v2, or Go 1.26 and Node 22 | You want the script to choose Docker or a local build |
| Docker Compose | Docker Engine 28+ or Docker Desktop, Compose v2, buildx | You want to see and control every step |
| Prebuilt binary or source build | Go 1.26, Node 22, an existing PostgreSQL, Linux started as root | You cannot run Docker or want a single binary |

## Requirements

- Docker Engine with the Compose v2 plugin and the buildx plugin. Docker Desktop includes both.
  The checkout build stops at `failed to parse platform` when buildx is missing.
- Rootless Podman works for the container engine when its API socket is reachable as a Unix socket.
  The runner always dials `/var/run/docker.sock` inside its container, and Compose mounts the host
  side from `ARTEX_DOCKER_SOCK`; `install.sh` and `update.sh` resolve a rootless Podman socket
  (`podman info`), validate it, and write it to `.env`. Set `ARTEX_DOCKER_SOCK` yourself for any other
  engine path. Task networking, cgroup limits, port publishing and workspace ownership under
  rootless Podman are not verified yet (#799; follow-up to #742), so the scripts still warn rather
  than claiming full support.
- PostgreSQL 16 is started by the Compose files. A local binary or a standalone container needs an
  existing database.
- An Anthropic or OpenAI compatible API key for exploration. It can be set in `.env` or later in
  **System, LLM**.
- Ports 8787 (console) and 8788 (recording proxy) free on the host.

## Option 1: one-click script, recommended

```bash
git clone https://github.com/slackspac3/ARTEX-2.0.git
cd ARTEX-2.0
./install.sh
```

Choose **1) all-Docker**. The script creates `.env`, starts the stack and prints the URL. It can
also install Docker on supported Linux distributions.

### Set Up the Panel Administrator

[First-Time Setup](docs/images/panel-setup.png) · [Sign In](docs/images/panel-sign-in.png)

These steps apply to the ARTEX 2.0 fork. Other builds, including upstream releases, may use a different setup process. The original panel uses the fixed account `ARTEX`. The separate reporting administrator `admin` uses the [local account setup](docs/local-accounts.md). Use different passwords.

1. Keep first use on the local host or a trusted HTTPS origin. If managed access is enabled, sign in as a reporting Administrator before opening the original panel.
2. An authorized host operator reads the 32 hexadecimal characters from `setup.token` in the server's private key directory. In Docker the default path is `/app/keys/setup.token`, usually mounted from `./keys/setup.token`. Docker Desktop can use a named volume. Keep the file private. Never paste a token into a command line, support request or shared log. The token expires after one hour. Before setup is complete, a restart issues a new token.
3. Open `/setup` at the panel origin. On Set Up the Administrator Account, enter the current Setup Token and fill New Password and Confirm New Password. Choose Set Password and Sign In.
4. Verify sign-in with the new password. The one-time token is consumed and its file is removed after setup. The token cannot reset a configured account.

New passwords need at least 15 Unicode characters and at most 72 UTF-8 bytes. Control characters and all-whitespace values are invalid. Store a unique password in a password manager. See [Panel Administrator Password](SECURITY.md#panel-administrator-password) for password storage and legacy upgrades.

## Option 2: Docker Compose manual

```bash
git clone https://github.com/slackspac3/ARTEX-2.0.git
cd ARTEX-2.0
[ -f .env ] || cp .env.example .env   # set POSTGRES_PASSWORD, optionally an LLM key
# set ARTEX_RUNNER_TOKEN too: Compose refuses to start while it is empty
# (openssl rand -hex 32)
docker compose build artex artex-runner
docker compose --profile build-only build artex-worker artex-egress-proxy
docker compose up -d
```

`ARTEX_RUNNER_TOKEN` is empty in `.env.example` on purpose: it is a secret shared by the panel and
the runner, so each installation needs its own value. Paste what `openssl rand -hex 32` prints after
`ARTEX_RUNNER_TOKEN=` before the first `docker compose` command. In PowerShell, where `cp` and
`openssl` may be missing, the same two steps are:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }   # keeps an existing .env
$b = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
-join ($b | ForEach-Object { $_.ToString('x2') })   # paste the output after ARTEX_RUNNER_TOKEN=
```

The two build commands are both needed: `artex-worker` and `artex-egress-proxy` are build-only
services the runner instantiates per task, and a plain `docker compose up -d --build` skips them
(the first task then fails with `No such image: artex-egress-proxy:local`, #900).

Open the panel locally and follow [Set Up the Panel Administrator](#set-up-the-panel-administrator).

Check the stack:

```bash
docker compose ps
docker compose port artex 8787
curl -sS http://127.0.0.1:8787/api/health
```

`/api/health` answers `{"ok":true}` without a session. `docker compose port` should show
`127.0.0.1:8787`.

### Docker Desktop on Windows and macOS

Docker Desktop serves host bind mounts in a way that defeats the agent isolation self-test, so the
`artex` container can restart in a loop with `self-test failed`. Layer the named-volume file:

```bash
# From this checkout — the build-only sandbox images need an explicit build (#900):
docker compose build artex artex-runner
docker compose --profile build-only build artex-worker artex-egress-proxy
docker compose -f docker-compose.yml -f docker-compose.desktop.yml up -d
```

Use the same `-f` pair for later commands (`logs`, `up -d artex`, `down`). On Windows, `./install.sh`
(Git Bash) layers the overlay itself by setting `COMPOSE_FILE` in `.env`, which later `docker compose`
commands and `./update.sh` pick up. If `./keys` already holds a bind-mount deployment's keys, it
leaves `COMPOSE_FILE` unset: seed the volumes as the README section below describes, then set it. Docker Engine inside WSL2
with the repository under `/mnt/c` has the same problem: use the overlay or move the checkout to the
WSL2 native filesystem. See the README section
[Docker Desktop on Windows and macOS](README.md#docker-desktop-on-windows-and-macos) for the
migration of an existing `keys` and `data` directory.

### Access from another machine

The console binds `127.0.0.1` by default. To reach it from Windows when ARTEX 2.0 runs in WSL, from a
remote server, or from another host, either keep the loopback binding and use a tunnel:

```bash
ssh -L 8787:127.0.0.1:8787 user@server
```

then open <http://localhost:8787> on your machine, or expose it deliberately:

```bash
# .env
ARTEX_BIND_ADDR=0.0.0.0
```

```bash
docker compose up -d artex
```

Only expose it behind a firewall or a reverse proxy. The setup token protects the first-run claim,
not the console afterwards.

## Other installation paths

- Prebuilt binaries and release archives: see [Installation](README.md#installation) options 3 and 5.
- Build the binary from source: see option 4 in the same section.
- Prebuilt GHCR images: `0.7.1` and later are published and pull anonymously; see
  [Compose stack from the prebuilt image](README.md#compose-stack-from-the-prebuilt-image).
- Kubernetes: the Helm chart in [`deploy/helm/artex`](deploy/helm/artex/README.md) runs the panel,
  PostgreSQL and the sandbox runner with its Kubernetes backend: each task runs in its own pods, and
  no container runtime socket is mounted. It needs Kubernetes 1.31 or later, a CNI that enforces
  NetworkPolicy and images of 0.7.2 or later.

## Troubleshooting

### `required variable ARTEX_RUNNER_TOKEN is missing a value`

Compose stops before it builds or starts anything because `.env` is missing or its
`ARTEX_RUNNER_TOKEN=` line is empty. `.env.example` ships no token, and only `install.sh` and
`update.sh` generate one. Run Compose from the checkout, create `.env` if it does not exist, and set
the token as shown in [Option 2](#option-2-docker-compose-manual), which has the PowerShell commands
for Windows. Paste the printed value itself: Compose runs no command it finds in `.env`, so a line
such as `ARTEX_RUNNER_TOKEN=$(openssl rand -hex 32)` is refused at start.

If `.env` holds a token and the message stays, the shell has an empty `ARTEX_RUNNER_TOKEN` of its
own, and Compose reads the shell before `.env`. Remove it with `unset ARTEX_RUNNER_TOKEN`, or
`Remove-Item Env:ARTEX_RUNNER_TOKEN` in PowerShell.

### `http://localhost:8787` does not answer

1. `docker compose ps` must show `postgres` and `artex` as running, not restarting.
2. `docker compose port artex 8787` must show a mapping. If it prints nothing, you started the wrong
   Compose file or an override removed the ports.
3. `curl -sS http://127.0.0.1:8787/api/health` on the Docker host. If it returns `{"ok":true}`, ARTEX 2.0
   is up and the problem is networking or the browser.
4. Read the startup log: `docker compose logs --tail=120 artex`. Do not share the setup token.
5. If the browser is not on the Docker host, see [Access from another machine](#access-from-another-machine).

### The `artex` container restarts in a loop

Look for `self-test failed` or `crash` in the logs. On Docker Desktop, or with Docker Engine inside
WSL2 on `/mnt/c`, use the [Desktop overlay](#docker-desktop-on-windows-and-macos). On native Linux,
check that `./data`, `./keys` and `./skills` are on a filesystem that enforces POSIX ownership, not a
Windows or 9p mount.

### SELinux denies access to `./data`, `./keys` or `./skills`

On Fedora, RHEL, Rocky or Alma with SELinux enforcing, a bind mount needs a label. Layer the opt-in
overlay, which applies private `:Z` labels to `./data` and `./keys` so only the ARTEX 2.0 container can
read the keys, and a shared `:z` label to `./skills`, which the sandbox workers read too:

```bash
docker compose -f docker-compose.yml -f docker-compose.selinux.yml up -d
```

Do not add `:z` to `./data` or `./keys`: a shared label lets other containers on the host read the
encryption keys. Keep secrets out of `./skills` for the same reason. The shared label also lets
processes in other containers write `./skills` where its file permissions allow.

A file in `./skills` can still end up with a label the sandbox workers cannot read. A skill created
in the panel (a new skill, or a new file in one) may get the panel container's private label, and a
file moved into `./skills` on the host keeps the label it had before (`mv` and `cp -a` keep it,
and so does copying over an existing file; only a new file created or copied there gets the shared
label). Restarting a container does not reliably fix this: Podman skips relabeling a volume it has
already relabeled. Relabel the tree on the host (`-H` follows `./skills` if it is a symlink), then
check that the files show `container_file_t:s0`:

```bash
sudo chcon -R -H -t container_file_t -l s0 ./skills
ls -RZ ./skills/
```

### `docker buildx version` fails

Install the buildx plugin:

- Debian/Ubuntu: `sudo apt-get install docker-buildx-plugin`
- Fedora: `sudo dnf install docker-buildx-plugin`
- macOS with Colima: `brew install docker-buildx`

### A local build stops with `agent isolation self-test failed`

A binary started outside Docker (`./install.sh` option 2, `./start.sh`, `./artex`) runs agent
processes as an unprivileged executor (uid 10001), and startup is fail-closed when that isolation
cannot be checked:

- `the server is not root` or `the privilege drop is off`: start ARTEX 2.0 as root, for example
  `sudo ./start.sh`.
- `the probe did not run through the Bash shim: exit status 126 ... Permission denied`: the key
  directory is the directory of the `artex` binary, which the server makes 0700, so the executor
  cannot run the binary. Builds from this checkout default to `keys/` next to the binary. With an
  older build, start it with `ARTEX_JWT_KEY_DIR="$PWD/keys"`, after moving any existing `jwt.key` and
  `secret.key` into `keys/` (without `secret.key` the stored secrets cannot be decrypted), and
  `chmod 755` the binary's directory once.

### `fork/exec /usr/bin/bash: no such file or directory`

The agent Bash tool starts `bash` before running your command, so your command never ran. This is a
host or image problem, not a command error. Inside the container or on the host:

```bash
ls -l /usr/bin/bash /bin/bash /bin/sh
file /usr/bin/bash
ldd /usr/bin/bash
```

Install bash if it is missing (`apt-get install -y bash` on Debian/Ubuntu, `apk add bash` on Alpine).
If only `/bin/bash` exists, create the expected path with `ln -s /bin/bash /usr/bin/bash` as root, or
use the official Docker image, which includes bash. Restart ARTEX 2.0 after the fix.

### The top right says `dev`

`dev` means the build carried no version stamp, not a different branch. A checkout built through
`install.sh` or `update.sh` on current main stamps `ARTEX_VERSION` from `git describe` and
`ARTEX_REVISION` from `git rev-parse HEAD`. To identify an older local build, run `git describe
--tags --always --dirty` or `git rev-parse HEAD` in the checkout it was built from. If the checkout is
gone, the image ID and build date are the only remaining identifiers.

### Port 8787 or 8788 is already allocated

Stop the process using the port (`ss -ltnp | grep 8787`) or change the host side of the mapping in
`docker-compose.yml`. The container side stays 8787.

### I Cannot Find the Panel Setup Token

On this fork the token is stored in a private file. Check the service’s actual key directory, including any `ARTEX_JWT_KEY_DIR` override, volume mapping and service account permissions. Keep the directory private. If initial setup is incomplete and the file is missing, restart the service and use the newly issued token. A restart invalidates the previous value.

After enrollment, use the existing panel password. Restarting cannot change it. If access is lost, contact the deployment owner and follow the approved recovery procedure. Do not delete key files, accounts or volumes. For managed reporting, use [local account recovery](docs/local-accounts.md).

### The GHCR image cannot be pulled

`ghcr.io/baarai/artex:0.7.2` pulls without GHCR credentials. A `denied` error means the tag is
misspelled or predates the first publish: set `ARTEX_IMAGE_TAG` to a published tag (`0.7.2` or
`latest`), or use the checkout build in [Option 2](#option-2-docker-compose-manual).

## Update and back up

Update a checkout build with `./update.sh`, or after a `git pull` rebuild the images with the two
`docker compose … build` commands from [Option 2](#option-2-docker-compose-manual) (the
`--profile build-only` one rebuilds the per-task sandbox images too) and run `docker compose up -d`.
Back up PostgreSQL, `./data` and `./keys`: see [Backups](README.md#backups). A database
dump without `keys/secret.key` cannot restore the encrypted secrets.

## Getting help

Open an installation issue with your OS, Docker setup, installation method, `docker compose ps`,
the exact error and the last 120 log lines. Remove the setup token, passwords, API keys and target
data first. The issue form asks for these fields.
