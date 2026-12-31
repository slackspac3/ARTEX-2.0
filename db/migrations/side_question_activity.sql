-- depends-on: assurance_governance
-- Only a fresh panel checkpoint registers a row. No inference from an existing
-- session, a task identifier, or metadata restored from an archive.
SELECT set_config('lock_timeout', '2s', true)
WHERE (SELECT setting::int FROM pg_settings WHERE name = 'lock_timeout') NOT BETWEEN 1 AND 2000;

CREATE TABLE side_question_activity (
    session_key TEXT PRIMARY KEY REFERENCES side_question_sessions(session_key) ON DELETE CASCADE,
    workspace TEXT, -- '' is local, NULL permanently excludes a mixed session
    last_write_at TIMESTAMPTZ NOT NULL DEFAULT statement_timestamp()
);

-- A write under a different binding invalidates the marker, never transfers it.
-- Never record the message, model, actor, source IP, or read/access history.
CREATE FUNCTION touch_side_question_activity() RETURNS TRIGGER AS $$
BEGIN
    UPDATE side_question_activity
    SET last_write_at = GREATEST(last_write_at, statement_timestamp()),
        workspace = CASE WHEN workspace='' AND NOT EXISTS (SELECT FROM assurance_workspace)
                         THEN ''
                         WHEN workspace<>'' AND EXISTS (
                             SELECT FROM assurance_workspace a
                             WHERE a.singleton AND a.workspace=side_question_activity.workspace
                               AND a.tenant='local' AND a.client='password' AND a.audience='v1'
                         ) THEN workspace END
    WHERE session_key=NEW.session_key AND workspace IS NOT NULL;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER touch_side_session_after_update
    AFTER UPDATE ON side_question_sessions FOR EACH ROW
    EXECUTE FUNCTION touch_side_question_activity();
CREATE TRIGGER touch_side_request_after_insert
    AFTER INSERT ON side_question_requests FOR EACH ROW
    EXECUTE FUNCTION touch_side_question_activity();
-- Ignore intermediate streamed fragments. A running session is excluded until
-- its completion, interruption or cancellation records the final activity time.
CREATE TRIGGER touch_side_request_after_status
    AFTER UPDATE OF status ON side_question_requests FOR EACH ROW
    WHEN (OLD.status IS DISTINCT FROM NEW.status)
    EXECUTE FUNCTION touch_side_question_activity();
