# Upstream Maintenance and Release Review

The [weekly check](https://github.com/slackspac3/ARTEX-2.0/actions/workflows/upstream-review.yml) runs Mondays at 06:17 UTC and on manual dispatch. Its summary compares the public upstream head with the last observation in the [review register](upstream-review.json). It reads GitHub metadata and has read-only repository access. It makes no changes to either repository. An unavailable API, malformed response or divergent history fails the check and needs investigation. A successful run does not close open items.

## Review Register

At the 31 December 2026 comparison, the common ancestor was `80e73dab`. The upstream head was `9ec6a655`, 250 commits beyond the fork point including 52 merges. That figure includes fixes already applied independently. The observation is a comparison date, not a security sign-off. Use the [fork differences](fork-differences.md) for adoption decisions.

| Reference | Review Owner | What Remains Open |
| --- | --- | --- |
| `532bf703` | Platform Security | Establish connection authentication and a denial test with isolated fixtures. |
| `58a47ee0` | Engagement Owner | Verify the effective service restriction. The current host store rejects service-qualified permissions and cannot enforce a per-port allowance. |
| `9296e067` | Assurance Lead | Reconcile the actual effect of a request with independent evidence. Managed panel receipts do not cover every downstream operation. |

## Weekly Procedure

1. The maintainer opens the latest summary and records the observed and current commit IDs. On failure, check public API availability, rate limits and branch history before retrying. Keep the existing register intact until reconciled.
2. Compare applicable security advisories, dependency changes and reliability fixes. Treat critical advisories immediately. Assign an owner, affected version, regression case, disposition and review date. Carry forward every unresolved item, even when the weekly count is zero.
3. Use a separate review branch for each maintenance change. Preserve local accounts, restrictive role checks, audit attribution, retention and recovery. Include the test that would have caught the original problem. Avoid importing unrelated behaviour.
4. Record the reviewed revision, rationale, test run and remaining limits in [Fork Differences](fork-differences.md) and the [change log](../CHANGELOG.md). Update `observed` and `observed_on` only after triage. Add unresolved references to `pending`. Remove an item only after documenting its resolution or accepted risk and approver.
5. A second maintainer reviews the change and its rollback plan. Verify the commit on the [dashboard](testing-coverage.md), including any skipped checks. Keep a tested restore point. Do not downgrade a database with an older binary without validating compatibility on a copy.

To check the public metadata from the checkout, use Python 3 and curl. No GitHub token is needed.

```sh
python3 -B .github/ci/upstream_review.py
python3 -B -m unittest discover -s .github/ci -p 'test_upstream_review.py'
```

## Outstanding Verification

| Area | Evidence Still Needed |
| --- | --- |
| Dependencies | Track the two [remaining glob advisories](dependency-remediation.md#availability-update) until the parent library supports a patched release. |
| Deployment | A clean full CLI installation, startup, restart, upgrade and removal. Docker remains withdrawn. The legacy prebuilt Compose references upstream images. |
| Availability | Production proxy identity, shared-address behaviour, multi-replica throttling and actual cluster restart behaviour during a database outage. |
| Report custody | Compare restored legacy approvals with the original signed releases. Overwritten historical text cannot be reconstructed. Protect database backups and independent audit records. |
| Independence | Named account controls cannot prove two different people used them. Assign separate custodians and verify account provisioning, resets and approval activity independently. |
| Compatibility | Managed browser extension capture remains unsupported. Verify other recovery architectures independently. The downloadable recovery kit covers Linux x86-64 only. |
| Test reach | The inherited full workflow is manual. Automatic defensive regression tests cover selected approval and rate-limit cases. Live AI, external delivery and physical-device evidence require separate runs. No production, live OT or network-policy certification is implied. |
