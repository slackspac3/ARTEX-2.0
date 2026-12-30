# ARTEX 2.0 Installation Video Script

[artex-install-status-begin]: #

`verified-reporting-<attempt>` · The Docker archive covers standalone reporting only. Full ARTEX 2.0 installation remains unverified. [Installation FAQ](reporting-faq.md#installation-faq)

[artex-install-status-end]: #

Show CLI and Docker Checks and the two untested installations in the dashboard. Use fictional files for [Privacy Checks](../INSTALL.md#privacy-checks). Show [ZIP verification](testing-coverage.md#verify-the-downloads) before extraction. Keep personal paths and account details off screen.

This script describes the full application. Confirm the build and [installation scope](../INSTALL.md#installation-scope) before presenting any demonstration as verified.

Audience: a first-time self-hoster who has Docker but has never seen ARTEX 2.0.
Length: 75 to 90 seconds. Format: 16:9, 1080p, terminal and browser, captions, optional calm
voiceover. The commands must match [INSTALL.md](../INSTALL.md); if the guide changes, update this
script in the same pull request.

## Before recording

- Use a clean terminal, dark theme, font size 16 or larger, and a neutral prompt such as
  `~/artex-demo`.
- Use a staged sign-in form with synthetic, masked inputs. Never film the real token file, setup token, password, API key, cookie or client data. Check each frame before sharing.
- Pre-pull the base images so the build does not dominate the video.
- Keep the cursor movements deliberate. Cut dead time; do not speed up text the viewer must read.

## Shot list

| Time | Visual | On-screen text | Voiceover |
| --- | --- | --- | --- |
| 0:00 to 0:08 | ARTEX 2.0 logo and console screenshot | Install ARTEX 2.0 in three commands | ARTEX 2.0 is self-hosted and installs with Docker Compose. |
| 0:08 to 0:20 | Requirement card | Docker Desktop or Docker Engine, Compose v2, buildx. An LLM key is optional at install time. | You need Docker with Compose v2 and buildx. PostgreSQL comes with the stack. |
| 0:20 to 0:38 | Terminal: clone, enter, copy env | `git clone`, `cd ARTEX-2.0`, `cp .env.example .env` | Clone the repository and create your environment file. |
| 0:38 to 0:48 | Editor open on `.env`, cursor on `POSTGRES_PASSWORD` | Set `POSTGRES_PASSWORD` and `ARTEX_RUNNER_TOKEN` | Set a database password and the runner token. Add an LLM key here or later in the UI. |
| 0:48 to 1:05 | Terminal: compose build, compose up, compose ps | `docker compose build artex artex-runner`, `docker compose --profile build-only build artex-worker artex-egress-proxy`, `docker compose up -d`, `docker compose ps` | Build the stack images — the second command builds the sandbox images the runner starts per task. Three containers come up: ARTEX 2.0, its runner and PostgreSQL. |
| 1:05 to 1:20 | Show a schematic of the private key directory, then a staged panel form | `setup.token` and `/setup` | For this fork, the host operator obtains the token from a private file. The panel account is ARTEX. |
| 1:20 to 1:28 | Masked password fields | Set Password and Sign In | Choose a unique password with at least 15 characters and no more than 72 bytes in UTF-8. |
| 1:28 to 1:38 | Three troubleshooting cards | Cannot open: check `docker compose port artex 8787`. Docker Desktop: add the desktop overlay. Version says `dev`: run `./update.sh`. | If localhost does not answer, check the port mapping. On Docker Desktop use the overlay file. |
| 1:38 to 1:45 | End card | INSTALL.md, Discord | The full guide and troubleshooting are in INSTALL.md. Questions go to Discord. |

## Commands to record

```bash
git clone https://github.com/slackspac3/ARTEX-2.0.git
cd ARTEX-2.0
cp .env.example .env
# edit .env privately, using an independent database password and runner credential
docker compose build artex artex-runner
docker compose --profile build-only build artex-worker artex-egress-proxy
docker compose up -d
docker compose ps
# open http://localhost:8787
```

Docker Desktop alternative for the troubleshooting card (after the builds above; the overlay only
swaps the bind mounts for named volumes):

```bash
docker compose -f docker-compose.yml -f docker-compose.desktop.yml up -d
```

## Caption style

- Commands in monospace, one per line, no wrapping in the middle of a flag.
- Say "localhost port 8787" instead of reading the URL character by character.
- Use "one-time setup token", not "password", for the token.
- No meme captions or hype. The tone is a short, accurate setup demo.

## What not to show

- A real setup token, runner token, database password, API key or JWT.
- Real target names or captured traffic.
- A terminal history or shell prompt containing a username you do not want published.
