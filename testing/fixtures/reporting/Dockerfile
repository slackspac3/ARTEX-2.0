# Internal QA image. The test harness supplies an explicit mode and removes the image.
FROM node:24-alpine AS ui
WORKDIR /build/reporting
COPY reporting/package*.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY reporting/app.tsx reporting/api-fetch.ts reporting/reset.css reporting/build.mjs ./
COPY web/src/config/brand.ts ../web/src/config/brand.ts
COPY web/src/app/assurance/engagements/ ../web/src/app/assurance/engagements/
COPY internal/assurance/testdata/harbor.json ../internal/assurance/testdata/harbor.json
RUN node --test ../web/src/app/assurance/engagements/model.test.mjs && npm run build

FROM golang:1.26.12-alpine AS backend
WORKDIR /build
COPY go.mod go.sum ./
COPY internal/passwordstore/ internal/passwordstore/
COPY internal/assurance/ internal/assurance/
COPY cmd/reporting/ cmd/reporting/
RUN CGO_ENABLED=0 go test -mod=readonly ./internal/passwordstore ./cmd/reporting ./internal/assurance && \
    CGO_ENABLED=0 go build -mod=readonly -trimpath -ldflags="-s -w" -o /reporting ./cmd/reporting

COPY docs/*.md docs/
COPY reporting/README.md reporting/README.md
RUN CGO_ENABLED=0 go run -mod=readonly ./cmd/reporting/helpgen /help

FROM scratch
LABEL org.opencontainers.image.title="ARTEX 2.0 Reporting Test Fixture" \
      org.opencontainers.image.source="https://github.com/slackspac3/ARTEX-2.0"
COPY --from=backend /help/ /app/help/
COPY --from=backend /reporting /reporting
COPY --from=ui /build/reporting/dist/ /app/
COPY reporting/index.html web/public/brand-mark.svg web/public/logo.png db/migrations/assurance_governance.sql db/migrations/engagement_reports.sql db/migrations/assurance_accounts.sql db/migrations/engagement_approvals.sql /app/
USER 65532:65532
ENTRYPOINT ["/reporting"]
CMD ["-check"]
