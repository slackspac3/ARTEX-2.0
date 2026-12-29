-- One governed workspace per database. No source findings or evidence are copied.
CREATE TABLE assurance_workspace (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    workspace text NOT NULL,
    tenant text NOT NULL,
    client text NOT NULL,
    audience text NOT NULL
);
CREATE TABLE assurance_sessions (
    digest text PRIMARY KEY,
    workspace text NOT NULL,
    actor text NOT NULL,
    role text NOT NULL,
    context_id text NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE INDEX assurance_session_expiry ON assurance_sessions(expires_at);
CREATE TABLE assurance_decisions (
    id bigserial PRIMARY KEY,
    workspace text NOT NULL,
    finding_id bigint NOT NULL,
    revision text NOT NULL,
    actor text NOT NULL,
    outcome text NOT NULL CHECK(outcome IN ('recommended','approved','returned')),
    reason text NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX assurance_decision_history ON assurance_decisions(workspace,finding_id,id DESC);
CREATE INDEX assurance_decision_retention ON assurance_decisions(recorded_at);
CREATE TABLE assurance_events (
    id bigserial PRIMARY KEY,
    workspace text NOT NULL,
    actor text NOT NULL,
    role text NOT NULL,
    action text NOT NULL,
    outcome text NOT NULL,
    finding_id bigint,
    recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX assurance_event_retention ON assurance_events(recorded_at);
CREATE INDEX assurance_event_history ON assurance_events(workspace,id DESC);
