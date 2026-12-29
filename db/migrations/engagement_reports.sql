-- Curated after-action records. No foreign keys or access to source systems.
CREATE TABLE assurance_engagements (
    id bigserial PRIMARY KEY,
    workspace text NOT NULL,
    revision bigint NOT NULL DEFAULT 1,
    stage text NOT NULL DEFAULT 'draft' CHECK (stage IN ('draft','submitted','returned','approved')),
    editor text NOT NULL,
    contributors text[] NOT NULL,
    accepted_by text NOT NULL DEFAULT '',
    reason text NOT NULL DEFAULT '',
    payload jsonb NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX assurance_engagement_retention ON assurance_engagements(workspace, recorded_at);
CREATE INDEX assurance_engagement_list ON assurance_engagements(workspace, id DESC);
