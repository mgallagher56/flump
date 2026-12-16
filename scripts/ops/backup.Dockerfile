# Image for the Railway cron service that runs the scheduled backup (BE-03, ruling D12).
# Build context: the repository root. The owner points a cron service at
# scripts/ops/backup.railway.json, which names this file. Runbook: docs/runbooks/backup-restore.md.
#
# Holds only what backup-run.ts needs: Postgres 18 client tools (pg_dump must be at least the
# server's major version), age for encryption, and Bun. No repository secrets are baked in;
# every value comes from the service's variables at run time.
# Base images pinned by digest (BE-01, M17).
FROM mirror.gcr.io/oven/bun:1.4.5-slim@sha256:b780593f3e10918cbdaec3d5a08d52224b9198069a65eb47812085c2ec007643 AS bun

FROM mirror.gcr.io/library/postgres:18-bookworm@sha256:e742a2668255221388004f3a42b6150a2103f5054ab3a4a93ae9e4f01e551c35
RUN apt-get update \
  && apt-get install -y --no-install-recommends age ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun

WORKDIR /app
COPY scripts/ops/backup-lib.ts scripts/ops/backup-run.ts scripts/ops/backup-restore.ts ./scripts/ops/

# Never run the database server here: replace the postgres image's entrypoint.
USER postgres
ENTRYPOINT []
CMD ["bun", "scripts/ops/backup-run.ts"]
