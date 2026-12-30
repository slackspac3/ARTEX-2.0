# Runtime for local-only Go tests. The repository and test binaries are mounted read-only.
FROM postgres:16
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl python3 && apt-get clean
USER postgres
ENTRYPOINT ["/bin/bash", "/src/.github/ci/postgres-tests.sh"]
