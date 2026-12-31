#!/usr/bin/env bash
set -euo pipefail

# No host database connection is accepted. Run only in the isolated test image.
test "$(ls /sys/class/net)" = lo
export HOME=/tmp/sandbox PGDATA=/tmp/pgdata
mkdir -p "$HOME"
pg=()
if [[ $1 == permissions ]]; then
  test "$(id -u)" = 0
  pg=(gosu postgres)
  chown postgres "$HOME"
else
  test "$(id -un)" = postgres
fi
umask 077
password=$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')
printf '%s\n' "$password" > "$HOME/password"
if [[ $1 == permissions ]]; then chown postgres "$HOME/password"; fi
"${pg[@]}" initdb --no-sync --auth-local=peer --auth-host=scram-sha-256 --pwfile="$HOME/password" --no-locale -E UTF8 >/dev/null
umask 022
"${pg[@]}" pg_ctl -s -l /tmp/postgres.log -o "-F -k /tmp -c listen_addresses=127.0.0.1 -c max_connections=250 -c synchronous_commit=off" -w start
trap '"${pg[@]}" pg_ctl -s -m fast stop' EXIT
"${pg[@]}" createdb -h /tmp artextest
dsn="postgres://postgres:$password@127.0.0.1:5432/artextest?sslmode=disable"

args=()
permission_tests='^(Test.*AsRoot|TestOpenJepaDirRefusesAnotherOwner|TestExecDropShimInheritsNoNewPrivs)$'
case "$1" in
  server)
    export ARTEX_PG_DSN="$dsn"
    export ARTEX_TEST_PREMOUNTED=1
    required=(TestAccountAccessEndToEnd TestStageTaskFilesAcrossMounts TestConnectWithoutPasswordRealPG
      TestAccountAccessSelectOneSession TestFSConcurrentCreateOnlyOneWriter TestUpdateCheckDoesNotBlockOrInheritCancellation
      TestSideSnapshotWaitFlushesPending TestStagnationAllowsOperatorQuestionAndKeepsWarning
      TestExtendPausedTaskAddsOnlyTheExtension TestArchiveRestoreKeepsPausedBudget TestLLMTelemetrySample
      TestDNSLogHostToolAvailability TestDreamerPassDiagnosticLogSafety TestDreamerFactsReadATaskOnce
      TestPauseShiftsTaskDeadlineOnResume TestDeadlineCoordinatorDoesNotSettlePausedTask
      TestRestoredPausedTaskPastDeadlineIsNotSettled TestResumedTaskSettlesAtCreditedDeadline
      TestAIGovernanceAccess TestTaskSandboxRunInfoCarriesBlockRules TestTaskSandboxRunInfoRejectsInvalidBlockRule
      TestServiceApprovalCannotGrantHost TestScopeRequestRejectsUnknownRestrictions TestStoredDomainExclusionsFailClosed
      TestTurboAutoApprovesInScopeTargetsWhileBlockingNeverCIDRsAndBlockRules TestDecideEndpointRejectsActorFields
      TestTaskGoalsDoNotGrantScope TestRetargetTaskUpdatesGoalConstraintsScopeAndStopsStaleIntents)
    cd /src/server
    ;;
  db)
    export ARTEX_PG_DSN="$dsn"
    # The password migration test uses its own connection and temporary users table.
    export ARTEX_ASSURANCE_TEST_DSN="$dsn"
    required=(TestAccountSessionsOwnershipAndScope TestAccountSessionsCompetingRevocations TestPasswordHashUpgrade TestReportingMigrationUpgradeAndReopen
      TestAccountSessionsPagesAndTargetedSignOut TestNodesReadsOrderedKeysetPages TestNodesPagingIndexPrebuild
      TestWebSocketEndpointWithoutPort TestLLMTimingsWorkspaceBoundary
      TestFindingStatusReopensProvedGoals/single_delete_reopens_goal_with_only_proof
      TestFindingStatusReopensProvedGoals/delete_rolls_back_when_goal_update_fails
      TestFindingStatusReopensProvedGoals/delete_keeps_goal_met_when_valid_proof_remains
      TestGoalReopenCapabilityAndHostFallback/capability_goal_reopens_when_sole_finding_deleted
      TestTaskEgressGrants TestIDNBlockRulesPerLabelFallback TestAIGovernanceWorkspaceAndRetention TestRotationSchemaCompatibility
      TestSideClearLateWritersAndDeletedParent TestSideClearLocksRequestBeforeActivity
      TestServiceScopeWriteBoundary TestRetiredScopeCannotJustifyApproval TestSeedInitialGoalOperatorScopeDoesNotGrant
      TestStoredDomainExclusionReview TestStoredDomainExclusionsAcrossUpgrade
      TestRotateSecretKeyAtomicallyReencryptsAndInvalidatesSessions)
    cd /src/db
    ;;
  metrics)
    export ARTEX_PG_DSN="$dsn"
    required=(TestFirstOutputMetering TestPromptBudgetTelemetryPrivacy TestPromptBudgetWarnOnceAcrossRecorderReplacement)
    cd /src/llmrec
    ;;
  privacy)
    export ARTEX_PG_DSN="$dsn"
    required=(TestDNSLogGuidanceFollowsResolvedTools TestAddIntentRejectsPrivateWorkspace TestDreamerDiagnosticsValidationCategories)
    args=(-test.run '^Test(DNSLogPolicyAllRolesAndCacheSplit|DNSLogGuidanceFollowsResolvedTools|IntentWorkspacePathReferences|AddIntentRejectsPrivateWorkspace|PlannerPrivateWorkspaceNotice|DreamerDiagnostics|MajorCompaction|GraphOverview)')
    cd /src/agent
    ;;
  rotation)
    export ARTEX_PG_DSN="$dsn" ROTATION_DISPOSABLE=yes
    required=(TestRotateSecretsScriptAtomicFilesAndPermissions TestRotationMaintenanceFixture)
    args=(-test.run '^Test(RotateSecretsScriptAtomicFilesAndPermissions|RotationMaintenanceFixture)$')
    cd /src/cmd/artex
    ;;
  storage)
    required=(TestS3CancelledMultipartAbortsWithFreshContext)
    args=(-test.run '^TestS3CancelledMultipartAbortsWithFreshContext$' -test.count=5)
    cd /src/archivestore
    ;;
  chronology)
    required=(TestPageKeepsOrderWithinOneSecond TestPageOrderAfterArchiveRestore TestOrderSurvivesPartialRestore TestImportIgnoresInvalidOrdinal TestTrafficArchiveCoverageOmitsStreamContent)
    args=(-test.run '^Test(Page|OrderSurvives|ImportIgnores|ImportArchiveWithoutOrdinals|Ordinals|NextOrdinal|EveryRecorderStoresOrdinal|Legacy|EqualOrdinals|ForeignHARGoesByStartTimeThenPlace|BackfillContinues|TrafficArchive|ArchiveBodyHeaders|StartsWithinMicroseconds)')
    cd /src/traffic
    ;;
  service)
    required=(TestClientRefusesRedirects TestClientRefusesDowngradeAndPostRedirects TestKubeEmptyTokenAfterPodListDoesNotRecordPendingCreate TestServiceErrorPrivacy)
    args=(-test.run '^Test(ClientRefuses|KubeEmptyToken|KubeClientDeleteAndErrors|ServiceErrorPrivacy)')
    cd /src/sandbox
    ;;
  denials)
    export ARTEX_PG_DSN="$dsn"
    required=(TestJudgeDeadlineRejectsLateAllow TestJudgeParentCancellationPreservesDeny
      TestEnrichDNSWithoutTargetScopeQueriesNoResolver TestEnrichDNSRevokedBeforeRunQueriesNoResolver
      TestUserAllowCannotBypassApproval TestArgvDenyAskRulesFailClosed)
    args=(-test.run "^($(IFS='|'; echo "${required[*]}"))$")
    cd /src/intercept
    ;;
  limits)
    required=(TestAcquireRefusesEndedContext TestBackoffWaitIsBounded TestBackoffRetryAfter TestRateLimited)
    args=(-test.run "^($(IFS='|'; echo "${required[*]}"))$")
    cd /src/egress
    ;;
  permissions)
    export ARTEX_PG_DSN="$dsn"
    required=(TestExecDropShimInheritsNoNewPrivs TestExecutorPyExecAsRoot TestOpenJepaDirRefusesAnotherOwner)
    args=(-test.run "$permission_tests")
    cd /tmp
    ;;
  panel)
    export ARTEX_PG_DSN="$dsn"
    export ARTEX_TEST_DISPOSABLE_PANEL=1
    required=(TestPanelBrowser)
    args=(-test.run '^TestPanelBrowser$')
    cd /tmp
    ;;
  performance)
    export ARTEX_ASSURANCE_TEST_DSN="$dsn"
    required=(TestReportingReadPerformance)
    args=(-test.run '^TestReportingReadPerformance$')
    cd /src/internal/assurance
    ;;
  assurance)
    export ARTEX_ASSURANCE_TEST_DSN="$dsn"
    required=(TestPostgresReview/EngagementReports TestManualAccounts TestManagedPanelAuditBoundary
      TestManagedPanelCommitEvidence TestPanelResponseSemantics
      TestAssuranceProbeSeparation TestManagedSignInBackoff TestManagedSignInAdmission TestManagedSignInRecovery
      TestInternationalReportText TestEngagementAccountPrecondition
      TestApprovalHistoryAndOversight TestApprovalMigrationPreservesCurrentRevision TestApprovalHistoryRetention)
    cd /src/internal/assurance
    ;;
  *) exit 2 ;;
esac

# Avoid publishing generated test credentials or fixture content in Actions logs.
/suite.test -test.v -test.parallel=4 -test.timeout=30m "${args[@]}" > /tmp/results 2>&1 || {
  # A fixture may write NUL bytes. Only expose the parent Go test name,
  # never its arbitrary subtest labels or private diagnostics.
  LC_ALL=C grep -aEo '^(--- FAIL: Test[A-Za-z0-9_]+|panic: test timed out|Panel check failed during )' /tmp/results || true
  echo "Test process failed in $1. Reproduce locally for private diagnostics."
  exit 1
}
grep -qx PASS /tmp/results
case "$1" in
  server|db|assurance) python3 -B /src/.github/ci/suite_metrics.py /tmp/results ;;
esac
if [[ $1 == performance ]]; then
  grep -E '^PERFORMANCE( [a-z0-9_]+=[0-9]+)+$' /tmp/results
fi
for name in "${required[@]}"; do
  grep -Fq -- "--- PASS: $name " /tmp/results || { echo "Missing required test pass for $name"; exit 1; }
done
# The permission tests must pass in their own container. The parent checks
# the child helper. The remaining two integrations require external services.
# Never publish fixture text or test credentials.
awk -v suite="$1" -v permissions="$permission_tests" '
  /^--- PASS:/ {passed++}
  /^--- SKIP:/ {
    skipped++
    if (suite == "server" && ($3 ~ permissions ||
        $3 ~ /^(TestExecDropShimNoNewPrivsHelper|TestLiveContextReview|TestTaskArchiveSandboxDocker)$/)) {
      print "Expected skip", $3
    } else {
      print "Unexpected skip", $3
      unexpected++
    }
  }
  END {
    printf "Top-level tests passed %d, skipped %d\n", passed, skipped
    if (unexpected || !passed) exit 1
  }' /tmp/results
