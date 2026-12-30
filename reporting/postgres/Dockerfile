# ARTEX 2.0 managed reporting database. Update this index digest with the
# PostgreSQL minor version and re-run the cross-distribution restore test.
FROM postgres:16.16-alpine3.25@sha256:e7642ac3e515e24afb33f63eb6a21f3326e4c0ae6110129f5ef206ee48502c93
# The official base predates the BusyBox and Kerberos fixes. Use the signed
# stable repositories from that image and fail closed if a patch is missing.
RUN set -eu; \
    apk upgrade --no-cache; \
    for name in busybox busybox-binsh ssl_client; do \
      apk info -e "$name>=1.38.0-r13"; \
    done; \
    apk info -e 'krb5-libs>=1.22.5-r0'; \
    postgres --version | grep -F 'PostgreSQL) 16.16'
LABEL org.opencontainers.image.title="ARTEX 2.0 Reporting Database" \
      org.opencontainers.image.source="https://github.com/slackspac3/ARTEX-2.0"
COPY --chmod=0755 start.sh /usr/local/bin/artex-db-start
COPY --chmod=0755 mark.sh /docker-entrypoint-initdb.d/99-artex-marker.sh
ENTRYPOINT ["/usr/local/bin/artex-db-start"]
CMD ["postgres"]
