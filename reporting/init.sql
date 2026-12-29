-- Runs once, on an empty standalone database. Keep bootstrap privileges
-- out of the web process. Docker mounts the two passwords separately.
DO $setup$
DECLARE
    credential text := btrim(pg_read_file('/run/secrets/database_password'), E' \t\r\n');
BEGIN
    IF length(credential) < 24 OR credential = btrim(pg_read_file('/run/secrets/postgres_admin'), E' \t\r\n') THEN
        RAISE EXCEPTION 'Use separate database passwords of at least 24 characters';
    END IF;
    EXECUTE format('CREATE ROLE reports LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD %L', credential);
END
$setup$;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO reports;
