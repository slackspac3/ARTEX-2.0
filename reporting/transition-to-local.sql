-- Optional offline transition of an explicitly selected, restored COPY.
-- Run through psql as the owner with -v expected_workspace=your-workspace.
-- No passwords, account imports or network requests. Not part of startup.
\set ON_ERROR_STOP on
BEGIN;
SELECT pg_advisory_xact_lock(74162632);
SELECT set_config('artex.expected_workspace', :'expected_workspace', true);
LOCK TABLE assurance_workspace IN ACCESS EXCLUSIVE MODE;
DO $transition$
DECLARE
 expected text := current_setting('artex.expected_workspace');
BEGIN
 IF NOT EXISTS (SELECT FROM assurance_workspace
     WHERE singleton AND workspace=expected AND tenant ~ '^[0-9a-f-]{36}$'
       AND client ~ '^[0-9a-f-]{36}$' AND audience ~ '^[0-9a-f-]{36}$') THEN
   RAISE EXCEPTION 'Expected an existing directory-bound copy with the specified workspace';
 END IF;
 IF to_regclass('assurance_accounts') IS NOT NULL THEN
    IF EXISTS (SELECT FROM assurance_accounts) THEN
      RAISE EXCEPTION 'Existing local accounts cannot be replaced';
    END IF;
 END IF;
 DELETE FROM assurance_sessions WHERE workspace=expected;
 -- Prior actor references remain historical. Pending reviews require fresh
 -- local authorship and handover before going to a local publisher.
 UPDATE assurance_engagements SET stage='draft',revision=revision+1,accepted_by='',reason=''
 WHERE workspace=expected AND stage IN ('submitted','returned','draft');
 UPDATE assurance_workspace SET tenant='local',client='enrolling',audience='v1' WHERE workspace=expected;
 INSERT INTO assurance_events(workspace,actor,role,action,outcome)
 VALUES(expected,'database-owner','Administrator','identity_transition','requested');
END
$transition$;
COMMIT;
