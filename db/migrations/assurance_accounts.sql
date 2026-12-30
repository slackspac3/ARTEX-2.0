-- Account IDs remain stable across role changes and are never reassigned.
-- Credentials are per-workspace. No directory identifiers, contact details or raw passwords.
CREATE TABLE assurance_accounts (
    workspace text NOT NULL,
    id text NOT NULL CHECK (length(id) = 64),
    username text NOT NULL CHECK (username ~ '^[a-z][a-z0-9_.-]{2,63}$'),
    role text NOT NULL CHECK (role IN ('Reviewer','Publisher','Executive','Auditor','Administrator')),
    salt bytea NOT NULL CHECK (octet_length(salt) = 16),
    verifier bytea NOT NULL CHECK (octet_length(verifier) = 32),
    hash_profile text NOT NULL DEFAULT 'argon2id-v19-m65536-t3-p1' CHECK (hash_profile = 'argon2id-v19-m65536-t3-p1'),
    setup_expires_at timestamptz,
    CHECK (setup_expires_at IS NULL OR (username='admin' AND role='Administrator' AND must_change)),
    enabled boolean NOT NULL DEFAULT true,
    must_change boolean NOT NULL DEFAULT true,
    failures integer NOT NULL DEFAULT 0 CHECK (failures BETWEEN 0 AND 5),
    locked_until timestamptz,
    PRIMARY KEY (workspace,id),
    UNIQUE (workspace,username)
);
