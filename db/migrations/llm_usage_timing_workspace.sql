-- depends-on: llm_usage_ttft
-- Bind telemetry to the workspace that recorded it. Legacy rows are unbound.
SELECT set_config('lock_timeout', '2s', true)
WHERE (SELECT setting::int FROM pg_settings WHERE name = 'lock_timeout') NOT BETWEEN 1 AND 2000;

DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_attribute WHERE attrelid=to_regclass('llm_usage')
                   AND attname='timing_workspace' AND NOT attisdropped) THEN
        ALTER TABLE IF EXISTS llm_usage ADD COLUMN IF NOT EXISTS timing_workspace TEXT;
    END IF;
END $$;
