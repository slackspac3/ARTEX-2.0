# AI Governance

Open Administration > AI Governance in the ARTEX 2.0 panel. The two read-only pilots help an administrator review retained side questions and estimate the cost of recent model use. Refresh takes a new database snapshot. It makes no provider request and changes no retention policy, pricing, credentials or model settings. Sample Data identifies fictional data.

Use your panel sign-in over a trusted connection. In a managed installation you also need an active Assurance Center Administrator session for the configured workspace. Reviewer or Publisher access alone cannot view these totals. These are workspace-wide operational figures. Do not treat them as per-client figures or include them in a client report.

## Retention Review

1. Check the update time and select a Minimum Age of 7, 30 or 90 days. The default is 30 days.
2. Compare Total Sessions with Requests. One saved session can contain many questions or just a parent checkpoint. Running Sessions counts sessions with a request still marked running.
3. Review the age distribution. The bands cover under 7 days, 7 through 29 days, 30 through 89 days and at least 90 days. Each day is 24 hours. A future activity timestamp appears under Unknown Age. Running sessions remain in the distribution.
4. Sessions for Review counts sessions at or beyond the selected age, excluding running sessions and unknown ages. This figure is a starting point for manual review. A session's age cannot establish that its evidence may be removed.

For example, at 30 days, two idle sessions aged 40 and 100 days and one running session aged 50 days count as three sessions, with two for review. Changing Minimum Age to 90 days leaves one for review. Neither selection changes stored records.

Age starts at the most recent recorded write to the session, including a saved parent checkpoint, a new request, a request status change, a memory update or clearing history. Intermediate streamed text does not reset the clock. Reading history, visiting the page and refreshing have no effect. Unsaved activity and access on another device may be invisible. A checkpoint can be saved even when there are no questions.

Estimated Storage sums PostgreSQL field sizes for the saved checkpoint, replay memory, question text and answer text. This excludes request metadata, attached files, indexes, other database overhead and other copies. The estimate cannot predict space recoverable from disk.

### Coverage and Evidence Holds

Only sessions created with a verified workspace binding after the activity migration are counted. A local panel without a reporting workspace has a separate scope. Earlier untracked sessions, restored task histories, and local sessions from before managed enrolment stay outside a managed preview. New writes cannot enrol earlier histories into a different workspace. A zero count does not establish that there is no historical data.

The pilot has no register of evidence holds. Held records may appear in age counts. Before any separate retention decision, confirm preservation requirements, authorised scope, unsaved work, recovery arrangements and approval with the evidence owner. Clearing side-question history can leave the last parent snapshot. Model records, transcripts, archives, replicas and backups have separate lifecycles. See [LLM Data Retention](llm-data-retention.md) and [Managed Reporting Retention](red-team-workspaces.md#limits-and-retention).

## Resource & Cost

Select a Usage Window of 1, 6 or 24 hours. The default is 24 hours. Figures cover all matching usage ledger rows through the update time within the current workspace. They can differ from [Model Timings](model-telemetry.md), which samples up to 200 calls. Usage can be recorded when message recording is disabled. Missing usage records cannot be reconstructed from this screen.

- Calls counts ledger entries. Errors counts those recorded with error status. Models counts distinct nonempty names. Different providers using the same model name count once.
- Input Tokens includes Cache Read Tokens and Cache Write Tokens. Adding the cache figures again would double count input.
- Average Duration measures total recorded call time. Average Time to First Output can include an event that precedes visible text. Each average includes only measured nonnegative values. Unmeasured and zero are different.
- Queue wait, simultaneous calls and explicit provider rate-limit events are unavailable from this ledger. An increase in duration or errors alone cannot identify throttling. This pilot imposes no new limits or retries.

### Cost Estimate

Enter an Input Rate and Output Rate in USD per million tokens to model a flat rate across the selected window. The rates stay in the browser view. They are neither submitted to the API nor saved as provider preferences.

The estimate is `(input tokens × input rate + output tokens × output rate) ÷ 1,000,000`. For example, 100,000 input and 20,000 output tokens at hypothetical rates of USD 2 and USD 5 would give USD 0.30. Cache input gets the same rate as other input. The calculation does not separately account for cache discounts or surcharges, mixed models, billing tiers or other charges. Current profile rates can change and do not establish the prices in effect at the time of each call. Use the provider invoice to reconcile actual spend.

## Access and Troubleshooting

The protected `GET /api/llm/governance?days=30&hours=24` endpoint returns `sampled_at`, `days`, `hours`, `retention` and `usage`. The response omits question text, answers, prompts, session keys, profile names, model names, task IDs, workspace names and credentials. Each read uses a consistent, read-only snapshot and a five-second application timeout. The authenticated health response advertises `ai_governance_v1`.

| Symptom | What to Check |
| --- | --- |
| Empty preview | Confirm the scope and update time. New tracking does not attribute legacy history. Expand the usage window if needed. |
| 400 | Use each supported filter at most once. Workspace and price parameters are refused. |
| 401 or 403 | Check the panel sign-in and, if managed, the reporting Administrator session and trusted HTTPS origin. |
| 404 | Check that the panel and server are from matching revisions. |
| 503 | Confirm the database binding and availability. Check for a timed-out read. Do not interpret a failed read as zero. |

## Upgrade and Verification

Before upgrading, verify a restorable backup. The `side_question_activity.sql` migration creates an activity table linked to side-question sessions and triggers that maintain write times when existing features save data. It never copies message bodies or backfills older sessions. A short lock timeout bounds migration lock waits. If the upgrade cannot acquire a lock, investigate competing transactions and retry in a maintenance window. Use [schema recovery guidance](ARCHITECTURE.md#history-index-and-timing-columns) if rolling back.

The database test `TestAIGovernanceWorkspaceAndRetention` covers age bands, active requests, local and managed scope, usage windows and missing measurements. The server test `TestAIGovernanceAccess` covers signed-in access, invalid filters, rejected writes, revoked sessions and unavailable reads. Use fictional inputs for manual checks. Inspect the response for content or identifiers and confirm that refreshing leaves counts unchanged when there are no writes.

CI also checks an upgrade from a database that predates reporting. It verifies that the upgrade creates the activity table and that reopening preserves the account. Two concurrency tests check that clearing history can finish while an answer is being saved and that late writes cannot restore cleared messages.
