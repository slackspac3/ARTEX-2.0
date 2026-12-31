# Dependency Remediation and Audit Scope

[Release Readiness Dashboard](testing-coverage.md) · [Database Migration](reporting-database-migration.md) · [Security Policy](../SECURITY.md)

The [original audit](https://github.com/slackspac3/ARTEX-2.0/actions/runs/52756132687) at [76752996](https://github.com/slackspac3/ARTEX-2.0/commit/767529966a116a5e323b18424d955a7bdaf9ccb5) recorded 89 critical or high package occurrences across 30 advisory IDs. An affected source package can produce many binary package entries. The counts describe package matches, not 89 different vulnerabilities.

[Verify the dependency audit ZIP](testing-coverage.md#verify-the-downloads) using `--kind dependency-audit` and the corresponding run digest. Integrity checks cannot extend scanner coverage to the [untested installations](../INSTALL.md#outstanding-verification).

## Audit During the Docker Withdrawal

The [audit at 52d4ac0f](https://github.com/slackspac3/ARTEX-2.0/actions/runs/52893679672/job/163751583613) found two high advisories for `ws` 8.23.1 in each of two existing lockfiles, for four occurrences. Both were updated at that time to [ws 8.23.2](https://github.com/websockets/ws/releases/tag/8.23.2) to address CVE-2026-162252 and CVE-2026-162253. The dependency check still rejects any high or critical finding.

## Availability Update

The [verified audit at a18d5fb4](https://github.com/slackspac3/ARTEX-2.0/actions/runs/52930037569/job/163870327304) identified two further high advisories, CVE-2026-162250 and CVE-2026-162251, in the two existing `ws` locks. Both now use [ws 8.23.4](https://github.com/websockets/ws/releases/tag/8.23.4). The high and critical gates remain in force.

Two findings remain for `glob` 14.0.9. The scanner identifies 15.0.5 for CVE-2026-162270 (medium) and 15.0.14 for CVE-2026-162268 (low). The parent package, `@electron/asar` 4.3.4, requires `^14.0.2`. Recheck when a 14.x fix or a compatible parent update is available. Track both findings during the [weekly review](upstream-maintenance.md).

## What Changed

| Audited Input | Critical | High | Resolution |
| --- | ---: | ---: | --- |
| Managed reporting database OS | 1 | 85 | 58 occurrences have version or vendor patch evidence. Another 23 concern packages or bindings absent from the new inventory. Five concern replaced components. See the comparison below. |
| Python lockfile | 1 | 2 | Removed the vulnerable `orjson` distribution from the build inputs. The existing two hash-locked compatibility packages supply the JSON import. |
| Total at the Baseline | 2 | 87 | No advisory IDs were suppressed. |

The local Linux amd64 comparison retained all 12 source manifests. Trivy 0.77.0 counted 1,225 package occurrences after the changes, down from 1,326 with the larger Debian image and original Python dependency. It reported zero at all five severities with the 2026-12-30 advisory database. The current result is always the specific run's `dependency-audit-<attempt>/advisories.json`. Counts can change with OS updates, architecture and feed revisions.

## Integrated Database Patch

The [BusyBox security record](https://raw.githubusercontent.com/alpinelinux/aports/3.25-stable/main/busybox/APKBUILD) identifies `CVE-2026-124747`. The old digest produced three high entries for a single advisory. The following versions were observed in the original and replacement Linux amd64 inventories.

| APK | Original | Alpine Fix | Verified Replacement |
| --- | --- | --- | --- |
| `busybox` | 1.38.0-r9 | 1.38.0-r12 | 1.38.0-r13 |
| `busybox-binsh` | 1.38.0-r9 | 1.38.0-r12 | 1.38.0-r13 |
| `ssl_client` | 1.38.0-r9 | 1.38.0-r12 | 1.38.0-r13 |

Source Compose and the installer use the `patched` build stage. The registry Compose file includes that recipe inline for use without a full checkout. CI checks the recipes agree. Both retain the official database entrypoint. OrbStack reuses the patched local image. The Helm default expects a preloaded patched image. The reporting test fixture uses a separate final stage with a migration guard. The isolated compatibility test checks an unmarked original Alpine volume, while the reporting test checks that unmarked storage is refused.

The expanded local scan covered 12 manifests and three database builds, including the equivalent inline recipe. It reported no critical or high matches across 1,315 package occurrences. Shared packages are counted once per scanned build. In `advisories.json` compare `databases.managed`, `databases.integrated` and `databases.inline`. Each records the source, image ID, pinned parent, PostgreSQL version, BusyBox version and installed package inventory. The original `database` and `databaseImage` fields retain their managed meaning. See [Package Maintenance](package-maintenance.md) for verification and rollback.

## Managed Reporting Database

The [database build](../reporting/postgres/Dockerfile) pins the official PostgreSQL 16.16 Alpine 3.25 index digest. A no-cache upgrade applies updates from the signed Alpine repositories. The stock parent had three high BusyBox entries, six medium, three low and one unknown. The updated build requires BusyBox, its shell and SSL client at `1.38.0-r13` or later and Kerberos at `1.22.5-r0` or later. A base digest alone does not pin subsequent package updates. Retain and verify the inventory and image ID for the build you actually deploy.

CI builds the database for the disposable reporting fixture under a temporary tag. It compares the local image ID and tag with Trivy, checks the distribution and package inventory, and runs `postgres --version` in an isolated container. The `managed` audit key refers to this fixture. A local database can differ from the image tested in CI.

For existing standalone data, review [legacy recovery](reporting-database-migration.md). The fixture refuses legacy storage and must never be given a real volume. A repository change does not patch an image already deployed.

### Original OS Findings

This table maps the Debian baseline to the replacement Linux amd64 runtime inventory. An absent package establishes only that the package manager did not list it. The comparison uses vendor fixes where the same component remains.

| Family | Rows | Advisory IDs | Evidence |
| --- | ---: | --- | --- |
| util-linux | 36 | CVE-2026-76642, CVE-2026-78408, CVE-2026-78409, CVE-2026-78410 | Only libuuid remains from util-linux. Alpine records fixes for CVE-2026-78408 in 2.42.3-r1 and the other three IDs in 2.42.3-r0. These 36 Debian package rows do not establish that every binary used affected code. [Source 1](https://raw.githubusercontent.com/alpinelinux/aports/3.25-stable/main/util-linux/APKBUILD) |
| MIT Kerberos | 12 | CVE-2026-137717, CVE-2026-144713, CVE-2026-144715 | MIT lists all three IDs under 1.22.4 fixes. Revision 1.22.5 also addresses a separate regression, CVE-2026-155441. [Source 1](https://web.mit.edu/kerberos/krb5-1.22/README-1.22.5.txt) |
| ncurses | 4 | CVE-2025-69720 | The upstream fix is dated 2025-12-13. Both Alpine packages use the later 6.6 patch level dated 2026-11-14. [Source 1](https://security-tracker.debian.org/tracker/CVE-2025-69720) [Source 2](https://invisible-island.net/ncurses/NEWS.html#index-t20251213) [Source 3](https://raw.githubusercontent.com/alpinelinux/aports/3.25-stable/main/ncurses/APKBUILD) |
| libxml2 | 1 | CVE-2026-6653 | Debian records the upstream fix in 2.11.0. The old Debian package contains 2.9.14 despite the leading 2.12.7 in its version string. [Source 1](https://security-tracker.debian.org/tracker/CVE-2026-6653) [Source 2](https://raw.githubusercontent.com/alpinelinux/aports/3.25-stable/main/libxml2/APKBUILD) |
| libxml2 | 5 | CVE-2026-86138, CVE-2026-86140, CVE-2026-86142, CVE-2026-86143, CVE-2026-86144 | Alpine records the fix for CVE-2026-86144 in 2.13.9-r3 and the other four IDs in 2.13.9-r4. [Source 1](https://raw.githubusercontent.com/alpinelinux/aports/3.25-stable/main/libxml2/APKBUILD) |
| libxml2 Python Bindings | 1 | CVE-2026-74860 | The advisory concerns Python bindings. Alpine separates py3-libxml2 from the C library. Neither py3-libxml2 nor Python appears in either inventory. No separate upstream patch claim. [Source 1](https://security-tracker.debian.org/tracker/CVE-2026-74860) [Source 2](https://raw.githubusercontent.com/alpinelinux/aports/3.25-stable/main/libxml2/APKBUILD) |
| glibc | 4 | CVE-2026-146838 | Alpine supplies musl in place of glibc. No glibc or glibc compatibility package is listed. [Source 1](https://security-tracker.debian.org/tracker/CVE-2026-146838) |
| dpkg | 1 | CVE-2026-91094 | The Alpine base uses apk-tools. No Debian dpkg package is listed. [Source 1](https://security-tracker.debian.org/tracker/CVE-2026-91094) |
| GnuPG | 7 | CVE-2026-24882 | Neither GnuPG nor dirmngr is listed in either runtime inventory. [Source 1](https://security-tracker.debian.org/tracker/CVE-2026-24882) [Source 2](https://dev.gnupg.org/T8045.html) |
| SQLite | 6 | CVE-2026-119373, CVE-2026-119374, CVE-2026-119379, CVE-2026-119586, CVE-2026-154739, CVE-2026-154740 | No SQLite package or sqlite-libs subpackage is listed in either runtime inventory. [Source 1](https://security-tracker.debian.org/tracker/source-package/sqlite3) |
| systemd | 4 | CVE-2026-16742 | No systemd package or subpackage is listed in either runtime inventory. [Source 1](https://security-tracker.debian.org/tracker/CVE-2026-16742) |
| Perl | 4 | CVE-2026-9538 | No Perl package or subpackage is listed in either runtime inventory. [Source 1](https://security-tracker.debian.org/tracker/CVE-2026-9538) |
| ACL | 1 | CVE-2026-54369 | No acl or libacl package is listed in either runtime inventory. [Source 1](https://security-tracker.debian.org/tracker/CVE-2026-54369) |

## Python and JavaScript Dependencies

The original Python lock selected `orjson==3.13.0` before uninstalling it. The advisory set includes [CVE-2026-120506](https://github.com/advisories/GHSA-x24x-6cph-g679), CVE-2026-111182 and CVE-2026-111186, plus lower-severity CVE-2026-111189. The upstream version had no available fix at review time. See the [maintainer guidance](https://blog.trailofbits.com/2026/12/10/unpatched-critical-vulnerabilities-in-orjson/) and [MeteorJSON release](https://pypi.org/project/meteorjson/).

The two locks enumerate 59 retained base distributions plus `meteorjson==3.13.0` and `meteorjson-orjson==0.1.0`. Installation uses [hash checking](https://pip.pypa.io/en/stable/topics/repeatable-installs/) and disables automatic resolution for that explicit set only. A build constraint denies the original package. The importer still declares an upstream `orjson` metadata requirement. The build accepts only that single expected missing-distribution diagnostic at the base check and verifies the replacement import and absence of the denied distribution. This is a dependency substitution. It does not repair the upstream package. CI independently tests the two wheels on CPython 3.12 Linux amd64 with a UTF-8 JSON round trip. The combined runtime and dynamically resolved extras remain outside this test.

Two medium CVE-2026-162207 entries remained in the first rescan. The web and sandbox npm lockfiles now select `minimatch` 11.0.31, above the scanner's fixed version of 11.0.25. The update also refreshes the two required helper packages. CI includes development dependencies in the source audit.

## Release Gate and Remaining Limits

1. Open [ARTEX 2.0 CI](https://github.com/slackspac3/ARTEX-2.0/actions/workflows/artex-ci.yml) and select the exact commit and attempt. Download the dependency artifact and [verify its checksum](testing-coverage.md#verify-the-downloads). Inspect `revision`, `scanner`, `manifests`, `packageOccurrences`, `databaseImage`, `database`, `severity` and `findings`.
2. A missing inventory, a scanner or parser error, or a new critical or high occurrence fails the dependency audit. The workflow uploads completed scan evidence before enforcing severity. If the scan itself failed, a report may be unavailable. Review lower severities and unknowns separately.
3. [Trivy's Alpine data](https://trivy.dev/docs/latest/coverage/os/alpine/) omits unfixed issues. This scanner version did not recognize the 3.25 end-of-life date. Check [Alpine support](https://alpinelinux.org/releases/) independently. The [official image](https://github.com/docker-library/postgres/blob/master/16/alpine3.25/Dockerfile) compiles PostgreSQL from source. Check [supported PostgreSQL releases](https://www.postgresql.org/support/versioning/) separately. Checking a version string does not scan that binary.
4. The OS audit covers three PostgreSQL builds. The pinned stock parent used for compatibility testing remains vulnerable in isolation. Existing deployments must be updated separately. The disposable Debian CI suite, combined application, other runtime images, untracked downloads, static copies, other architectures and live installations are outside this result. Helm, OrbStack and installer checks verify configuration only. No Kubernetes cluster or interactive installer is exercised.
5. Recheck the [remaining acceptance work](testing-coverage.md#what-remains-untested). Live providers require dedicated credentials and a test receiver. Physical accessibility needs human evidence. Neither is established by a dependency scan.
