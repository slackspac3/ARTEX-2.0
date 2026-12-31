-- depends-on: engagement_reports
-- Preserve only the client projection. No copy of drafts, notes or handover.
-- Existing approved rows can still be preserved by the version-aware reader.
-- Earlier overwritten revisions cannot be reconstructed.
ALTER TABLE assurance_engagements ADD COLUMN legacy_approval boolean NOT NULL DEFAULT false;
UPDATE assurance_engagements SET legacy_approval = true WHERE stage = 'approved';

CREATE TABLE assurance_approvals (
    workspace text NOT NULL,
    engagement_id bigint NOT NULL REFERENCES assurance_engagements(id) ON DELETE CASCADE,
    revision bigint NOT NULL CHECK (revision > 0),
    recorded_at timestamptz NOT NULL,
    reviewer text NOT NULL,
    publisher text NOT NULL,
    shared_administrator boolean,
    report text NOT NULL,
    sha256 text NOT NULL CHECK (sha256 = encode(pg_catalog.sha256(convert_to(report, 'UTF8')), 'hex')),
    CHECK (publisher = '' OR reviewer <> publisher),
    PRIMARY KEY (workspace, engagement_id, revision)
);
CREATE INDEX assurance_approval_retention ON assurance_approvals(workspace, recorded_at);

-- Only the retention transaction selects a workspace for deleting expired
-- snapshots or cascading expiry from their parent. This prevents accidental
-- writes by the application, not tampering by the database owner.
CREATE FUNCTION assurance_guard_approval() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' AND current_setting('artex.approval_retention_workspace', true) = OLD.workspace THEN
        RETURN OLD;
    END IF;
    RAISE EXCEPTION 'approved revisions are immutable';
END;
$$;
CREATE TRIGGER assurance_approval_immutable BEFORE UPDATE OR DELETE ON assurance_approvals
FOR EACH ROW EXECUTE FUNCTION assurance_guard_approval();
