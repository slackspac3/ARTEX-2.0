# Runtime for local-only Go tests. The repository and test binaries are mounted read-only.
FROM postgres:16 AS tests
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl python3 && apt-get clean
USER postgres
ENTRYPOINT ["/bin/bash", "/src/.github/ci/postgres-tests.sh"]

FROM tests AS browser
USER root
RUN apt-get update && apt-get install -y --no-install-recommends chromium fonts-liberation nodejs && apt-get clean
ENV ARTEX_TEST_CHROMIUM=/usr/bin/chromium
USER postgres

# Keep the default image small for database-only runs.
FROM tests AS database
