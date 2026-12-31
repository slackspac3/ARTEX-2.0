#!/bin/sh
set -eu
# Refuse legacy clusters before the upstream entrypoint can change ownership.
if [ -s "$PGDATA/PG_VERSION" ] && [ ! -f "$PGDATA/.artex-alpine16" ]; then
    echo "Existing database needs a logical restore into a new project. See the Reporting Database Migration Guide. Keep the original volume." >&2
    exit 1
fi
exec /usr/local/bin/docker-entrypoint.sh "$@"
