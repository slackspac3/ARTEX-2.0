# ARTEX 2.0 Release Integration Checks

These checks use the fictional Harbor Relay record and a fixed synthetic webhook message. They never need a customer report, a production model or a real notification recipient. The [release workflow](../../../.github/workflows/artex-ci.yml) separates automatic checks from opt-in external requests.

## Get the Matching Checkout

Use the reviewed revision of this fork. If you need a local checkout, start with these commands.

```sh
git clone https://github.com/slackspac3/ARTEX-2.0.git
cd ARTEX-2.0
```

## Reproduce the Automatic Checks

Run from the repository root with Node 24 and the Go version in [go.mod](../../../go.mod). The Node checks use built-in modules. The Go check runs a temporary HTTP receiver on loopback.

```sh
node --test testing/release/integrations/ai.test.mjs
node --test testing/release/integrations/privacy.test.mjs
node --test testing/release/integrations/delivery.test.mjs
go test -mod=readonly -count=1 ./testing/release/integrations
```

| Check | Evidence |
| --- | --- |
| 9. AI Explainability | The evaluator accepts a justified acknowledgment, requires uncertainty for a notice without acceptance and rejects an invented physical outage. It rejects incorrect or private citations, missing fields, extra text, an unexpected model and truncated responses. The offline tests supply synthetic replies. |
| 10. AI Privacy | ARTEX’s reporting projection must produce the same public JSON when private fields change. The synthetic provider request excludes internal notes, drafts, attribution and free text. Withdrawing an event removes its public references and blocks the evaluation if required evidence is missing. |
| 11. External Delivery | The actual Go webhook adapter sends to a temporary receiver. The test checks the payload allowlist, credential placement, accepted item count, permanent rejection and retry hints for HTTP 429 and 503. The separate Node test rejects stale, missing and mismatched receipts. |

## Configure Optional External Verification

Use a separate sandbox account for each integration. Create the following environments under GitHub repository Settings → Environments. Limit deployments to `main`, configure required reviewers where available and store each setting as an environment secret. Keep endpoint URLs and keys together in the same protected environment. Avoid shared production credentials.

| Environment | Required Secrets | Optional Repository Variable |
| --- | --- | --- |
| `artex-test-ai` | `ARTEX_TEST_AI_URL`, `ARTEX_TEST_AI_KEY`, `ARTEX_TEST_AI_MODEL` | `ARTEX_NIGHTLY_AI` |
| `artex-test-delivery` | `ARTEX_TEST_DELIVERY_URL`, `ARTEX_TEST_DELIVERY_KEY` | `ARTEX_NIGHTLY_DELIVERY` |

1. In Actions → ARTEX 2.0 CI → Run Workflow, choose `main`. Select only the external check you intend to run. Both inputs default to off.
2. Review the selected revision before approving any environment request. Open Live AI Evaluation or Live Notification Receipt to see the outcome.
3. To opt into scheduled requests, set only the corresponding repository variable to `true`. Remove it to disable scheduled requests. Approval requirements still apply. Pushes and pull requests do not trigger these external probes.

Both clients use one HTTPS POST with bearer authentication, a public IPv4 DNS name on port 443, certificate verification, no redirect following and no retries. Use a URL without embedded credentials, query parameters or fragments. Each request has a 30-second deadline, a 4 KiB body limit and a 64 KiB response limit. Return a successful HTTP status and `application/json`. The checks log the result and elapsed time on success. They do not log raw responses or secrets.

### AI Provider Contract

Set the complete chat completions endpoint and an exact model ID. The sandbox must accept `messages`, `response_format` set to JSON object mode and `max_tokens` set to 256. Configure a spending cap with the provider. The test limits the request count and output token request, but billing depends on the provider.

The provider must return the requested model ID and a single completed assistant message containing JSON. The evaluator compares each verdict, reason code and sorted evidence list against the synthetic record. A provider that resolves an alias to a different model ID will fail this check. Use the provider’s stable identifier. The evaluation measures three bounded claims in one synthetic case. It cannot establish general model quality, privacy of provider storage, or the behavior of every ARTEX model integration.

### Delivery Receiver Contract

The dedicated test receiver should authenticate the bearer token, accept the shape in [delivery.json](delivery.json) with a fresh UUID in `id`, record the receipt and respond with exactly the following JSON using the received ID.

```json
{"accepted":true,"id":"a1120810-48af-4a14-8631-862b8b1a2648"}
```

Never forward the synthetic event to operational channels. A successful external probe proves that this test receiver acknowledged the request. The live request uses a small independent client. The Go adapter is verified separately on loopback. Production email, chat delivery, queue scheduling and downstream processing remain unverified.

## Diagnose a Blocked or Failed Check

| Symptom | Next Step |
| --- | --- |
| Live job skipped | Check the selected ref, Run Workflow inputs and opt-in repository variables. Offline tests cannot confirm a live result. |
| Waiting for approval | Review the selected revision and environment in GitHub. |
| Exit 78 | The run lacks activation, runs outside an allowed GitHub event on `main`, or has missing configuration. The workflow supplies `ARTEX_LIVE_TESTS=1` only in the selected live steps. Check the environment secret names. A requested check with missing settings cannot pass. |
| Exit 1 | Check endpoint format, certificate, authorization, rate limits, timeout and response schema in the sandbox. Confirm the exact model ID or matching receipt ID. Keep private responses out of CI logs. |
| Fixture mismatch | Review changes to [Harbor Relay](../../../internal/assurance/testdata/harbor.json) and its public projection. Update the expected evidence only after reviewing its publication status. |

See the [coverage guide](../../../docs/testing-coverage.md) for dashboard interpretation and the [verification guide](../../../docs/reporting-verification.md) for the wider test scope.
