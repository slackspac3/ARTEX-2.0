#!/bin/sh
set -eu
# Only fresh clusters initialized by this image may be reopened in place.
test "$(cat "$PGDATA/PG_VERSION")" = 16
touch "$PGDATA/.artex-alpine16"
