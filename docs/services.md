# Outside services Flump uses

One list of every outside service, what it is for, and where it is set up in this repo. The repo is public, so this page holds names, purposes and regions only: no keys, account ids or personal details. Values live in each service's dashboard or in Railway variables (see `docs/runbooks/staging.md`).

"Status" is as last recorded on 25 December 2026. Check the runbook before relying on it.

## How it connects

```mermaid
flowchart LR
  subgraph Users
    Browser[Web browser]
    Phone[Phone app<br/>Expo]
    AI[Claude / ChatGPT<br/>over MCP]
  end

  subgraph Edge
    DNS[Cloudflare<br/>DNS, Email Routing,<br/>password Worker until launch]
    Reg[GoDaddy<br/>registrar]
  end

  subgraph Railway[Railway, Amsterdam]
    Marketing[Marketing<br/>static site]
    Web[Web app]
    Backend[Backend API]
    PG[(Postgres)]
    Bucket[(Receipts bucket)]
    Umami[Umami]
    Cron[Backup cron<br/>not set up yet]
  end

  Reg --> DNS
  DNS --> Marketing
  DNS --> Web
  DNS --> Backend
  Browser --> Marketing
  Browser --> Web
  Marketing -. visit counts .-> Umami
  Web --> Backend
  Phone --> Backend
  AI --> Backend
  Backend --> PG
  Backend --> Bucket
  Cron --> PG
  Cron --> Offsite[(Offsite backups<br/>S3-compatible)]

  Web <--> WorkOS[WorkOS AuthKit]
  Phone <--> WorkOS
  AI <--> WorkOS
  Backend --> WorkOS
  Backend --> Anthropic[Anthropic API]
  Backend --> Resend[Resend]
  Backend --> Sentry[Sentry]
  Web --> Sentry
  Web --> Stripe[Stripe<br/>Checkout and Portal]
  Stripe -- webhook --> Backend
  Phone --> RC[RevenueCat]
  RC --> Stores[App Store and Google Play]
  RC -- webhook --> Backend

  subgraph Build[Build and release]
    GH[GitHub<br/>Actions, CodeQL, Renovate]
    EAS[Expo EAS]
  end
  GH -. checks and releases .-> Railway
  EAS --> Stores
```

Dotted lines: Umami only when switched on, and GitHub only checks and releases (Railway deploys from its own dashboard; EAS builds are started by the "App release" workflow). Bank sync is not shown because no provider is built yet.

## Hosting and infrastructure

| Service                                                              | What it is for                                                                                                                                                                                                                                                                       | Where it is configured                                                                                                                      | Status                                          |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Railway                                                              | Hosts the web app, backend, marketing static site, Postgres, the receipts bucket, the backup cron service and self-hosted Umami. Region: Amsterdam (europe-west4). Its `production` environment is currently staging; there is no separate production yet.                           | `docs/runbooks/staging.md`, `docs/runbooks/first-deploy-pr368.md`, `docs/runbooks/region-move.md`, `docs/runbooks/marketing-static-site.md` | Live (staging); scheduled backup not set up yet |
| Railway Buckets (S3-compatible)                                      | Stores encrypted receipt files.                                                                                                                                                                                                                                                      | `apps/backend/src/receipts/`, `docs/runbooks/receipt-object-storage.md` (`AWS_*` variables)                                                 | Live (staging)                                  |
| Cloudflare                                                           | DNS for `flump.io`, Email Routing for inbound addresses such as `support@`, and a Worker that asks for a shared password on `flump.io` and `www`, set up in the Cloudflare account, outside the repo. It replaced a Zero Trust Access gate on 23 December 2026. Remove it at launch. | `docs/runbooks/launch-domain-and-email.md`                                                                                                  | Live                                            |
| GoDaddy                                                              | Registrar for `flump.io`.                                                                                                                                                                                                                                                            | Not in the repo (owner's account)                                                                                                           | Live                                            |
| Offsite S3-compatible storage                                        | Holds encrypted (age) database backups, on a different provider from Railway.                                                                                                                                                                                                        | `scripts/ops/backup-run.ts`, `scripts/ops/backup.env.example`, `docs/runbooks/backup-restore.md`                                            | Owner setup, check runbook                      |
| Uptime monitor (Better Stack or UptimeRobot, not chosen in the repo) | Checks `/health/ready` and `/healthz`, and receives the backup heartbeat.                                                                                                                                                                                                            | `docs/runbooks/uptime-and-alerts.md`                                                                                                        | Not confirmed                                   |

## Accounts, billing and email

| Service              | What it is for                                                                                                                                                                                   | Where it is configured                                                                                                           | Status                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| WorkOS (AuthKit)     | Sign-in, sessions and the sign-in emails. Also the authorization server for connecting Claude and ChatGPT over MCP.                                                                              | `@workos-inc/*` in `apps/web`, `apps/backend`; `docs/runbooks/mcp-oauth-workos.md`; `WORKOS_*` variables                         | Live (Staging environment)               |
| Cloudflare Turnstile | The human check on Flump's own sign-in page.                                                                                                                                                     | `apps/backend/src/modules/sign-in/`, `docs/runbooks/own-sign-in.md`; `OWN_SIGN_IN`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Built, switched off                      |
| Stripe               | Web payments for Flump Plus: Checkout and the Billing Portal. Stripe also sends receipts.                                                                                                        | `apps/backend` billing module, `docs/launch/entitlements-design.md`; `STRIPE_*` variables                                        | Built, sandbox                           |
| RevenueCat           | In-app purchases for Flump Plus on iPhone and Android, sitting between the stores and our webhook.                                                                                               | `docs/runbooks/revenuecat.md`; `react-native-purchases` in `apps/mobile`; `REVENUECAT_*` variables                               | Built, owner setup                       |
| Resend               | Flump's own email from `flump.io` (legal change notices, Flump Plus reminders and notices, monthly check-in reminders). Region: Ireland. Also used as SMTP for sending as `support@` from Gmail. | `apps/backend/src/mail/`, `docs/runbooks/email.md`; `RESEND_API_KEY`, `MAIL_FROM`                                                | Domain verified; backend not switched on |

## Product features

| Service                           | What it is for                                                                                                          | Where it is configured                                                                                                   | Status               |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------- |
| Anthropic (Claude API)            | "Ask about this page" answers, and reading a receipt into an expense.                                                   | `@anthropic-ai/sdk` in `apps/backend`, `docs/runbooks/ask-eval.md`, `docs/runbooks/receipt-eval.md`; `ANTHROPIC_API_KEY` | Built, behind a flag |
| Umami (self-hosted on Railway)    | Cookie-free visit counts for the marketing site. Off unless both its variables are set.                                 | `packages/ui/src/analytics/umami.ts`, `docs/runbooks/umami.md`                                                           | Owner setup          |
| Sentry                            | Error reporting for backend and web.                                                                                    | `apps/backend/src/instrument.ts`, `apps/web/app/entry.client.tsx`; `SENTRY_*` variables                                  | Check dashboard      |
| Bank and investment sync provider | Not built. The interface lists TrueLayer, Monzo and Starling as provider names, but only the CSV import adapter exists. | `packages/banking/`                                                                                                      | Planned              |

## Phone apps and stores

| Service                   | What it is for                                                                      | Where it is configured                                        | Status      |
| ------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------- | ----------- |
| Expo (SDK and EAS)        | Builds and runs the phone app.                                                      | `apps/mobile/app.config.ts`, `apps/mobile/eas.json`           | In use      |
| Apple (App Store Connect) | iPhone distribution and in-app purchase products.                                   | `docs/runbooks/testflight.md`, `docs/runbooks/revenuecat.md`  | Owner setup |
| Google Play               | Android distribution and in-app purchase products. Developer account being created. | `docs/runbooks/google-play.md`, `docs/runbooks/revenuecat.md` | Owner setup |

## Source control, CI and security

| Service                                                  | What it is for                                                                    | Where it is configured                | Status |
| -------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------- | ------ |
| GitHub                                                   | Repo, pull requests, Actions CI, releases (release-please), CodeQL code scanning. | `.github/`                            | Live   |
| gitleaks and Semgrep (run in GitHub Actions)             | Secret scanning and static analysis, both required checks. OWASP ZAP runs weekly. | `.github/workflows/security-scan.yml` | Live   |
| Renovate                                                 | Opens dependency update PRs.                                                      | `renovate.json`                       | Live   |
| Container registries (`mirror.gcr.io`, Docker Hub, GHCR) | Images for CI services such as Postgres and gitleaks.                             | `.github/workflows/`                  | Live   |

## Planning and files (not used by the product)

| Service      | What it is for                                                                             | Status            |
| ------------ | ------------------------------------------------------------------------------------------ | ----------------- |
| Trello       | Internal backlog board.                                                                    | In use            |
| Google Drive | Plans, decks and brand files. A receipts file picker from Drive is designed but not built. | In use / designed |

## Keeping this list current

Add a row in the same PR that adds an outside service, and keep secrets out. New outside services are the repo owner's call to approve.
