FROM node:24-alpine AS ui
WORKDIR /build/reporting
COPY reporting/package*.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY reporting/app.tsx reporting/reset.css reporting/build.mjs ./
COPY web/src/app/assurance/engagements/ ../web/src/app/assurance/engagements/
RUN npm run build

FROM golang:1.26.12-alpine AS backend
WORKDIR /build
COPY go.mod go.sum ./
COPY internal/assurance/ internal/assurance/
COPY cmd/reporting/ cmd/reporting/
RUN CGO_ENABLED=0 go test -mod=readonly ./cmd/reporting ./internal/assurance && \
    CGO_ENABLED=0 go build -mod=readonly -trimpath -ldflags="-s -w" -o /reporting ./cmd/reporting

FROM scratch
COPY --from=backend /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=backend /reporting /reporting
COPY --from=ui /build/reporting/dist/ /app/
COPY reporting/index.html web/public/logo.png db/migrations/assurance_governance.sql db/migrations/engagement_reports.sql /app/
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/reporting"]
CMD ["-mode", "preview"]
