# Incident runbook

For anything that stops users using Flump, risks their data, or exposes it (finding L16). One person (the owner) handles it during the private beta; the steps are written so they can be followed tired, at night, from a laptop.

## Severity

| Level | Means                                                  | Examples                                                                   | Respond      |
| ----- | ------------------------------------------------------ | -------------------------------------------------------------------------- | ------------ |
| P1    | Data lost, corrupted or exposed; or the whole app down | Bad migration, leaked secret, database gone, backend crash-loop            | Now          |
| P2    | A main feature broken for everyone, or backups failing | Sign-in broken, dashboard 500s, two missed backup heartbeats, failed drill | Same day     |
| P3    | Degraded, a workaround exists, or one user affected    | Slow page, one import failing, Sentry error spike with no user report      | Next workday |

A suspected data exposure is always P1, and UK GDPR gives 72 hours from awareness to report a notifiable breach to the ICO: start the clock in the log at step 1.

## Steps

1. **Open a log entry** (template below) with the time you noticed and the alert or report that told you. Write as you go; times in UTC.
2. **Stop the harm** before finding the cause:
   - Crash-loop or bad deploy: roll back (`first-deploy-pr368.md#rollback`; Railway, the service, Deployments, the last good one, Redeploy).
   - Data being damaged: stop writes (backend replicas to 0, or web maintenance), then follow `backup-restore.md` section 4. Never restore over the live database.
   - Leaked secret: rotate it first (`secret-scan.md`), then look for use.
   - Bank data at risk: `BANK_CONNECTIONS_ENABLED` stays false; if it was ever turned on, turn it off.
3. **Find what changed**: the last deploy (`deploy-log.md`), the Sentry release of the first event, Railway logs (`railway logs -s backend -n 200`), `/health` versus `/health/ready` (`uptime-and-alerts.md` section 5).
4. **Fix forward or keep the rollback.** Every fix goes through a PR with green CI, as normal; no hand edits to production data. If data needs repair, write it as a reviewed script, take a backup first (`bun scripts/ops/backup-run.ts` with `BACKUP_LABEL=pre-repair`), and run it once.
5. **Confirm recovery**: `bash scripts/ops/smoke.sh production`, monitors green, Sentry quiet for 30 minutes, sign in and check your own data.
6. **Tell users** if they noticed or their data was affected: what happened, what data, what you did, what they need to do (usually nothing). Plain words, no blame. For a personal-data breach decide within 72 hours whether to report to the ICO and record the decision and reason either way.
7. **Close the log** with RPO (data lost, minutes) and RTO (time to recovery), the cause, and follow-ups as issues. If a backup or restore was involved, add a drill-log entry.

## Personal data breach

Use this section alongside the steps above whenever personal data may have been seen, changed, lost or made unavailable by someone who should not have (E36 H4). Start at step 1 above; the 72 hours run from when you became aware, not from when you were sure.

### A. Revoke everything at once

Do the parts that match what leaked. Each is an owner step on Railway or WorkOS; no code change is needed.

1. **End every web session:** set a new `WORKOS_COOKIE_PASSWORD` (32 or more random characters) on the web service and redeploy. Every sealed session cookie stops opening, so everyone is signed out (`docs/security/crypto-inventory.md` section 3).
2. **End every WorkOS session**, which also stops mobile refresh tokens: revoke sessions in the WorkOS dashboard. Access tokens already issued live until they expire (minutes **[U]**: check the lifetime in the WorkOS dashboard). If the WorkOS API key leaked, roll it too.
3. **Stop every AI connection:** the quickest is `MCP_ENABLED=false` on the backend, which answers every AI app with 503. Then, in a Railway database shell, end both kinds: `UPDATE mcp_oauth_connections SET revoked_at = now() WHERE revoked_at IS NULL;` for apps people signed in from, and `UPDATE mcp_tokens SET revoked_at = now() WHERE revoked_at IS NULL;` for older tokens. Each is refused on its next call. No new tokens can be made in the app (24 December 2026); people connect an AI app by signing in, from Settings, Connect AI.
4. **Bank connections:** keep or set `BANK_CONNECTIONS_ENABLED=false`. If bank tokens or the banking key leaked, add a new key version and follow `bank-token-key-rotation.md`.
5. **Rotate every other key that could have leaked**, using the list in `docs/security/crypto-inventory.md`. Read its warnings first: rotating `MCP_AUDIT_HMAC_KEY` or `DELETION_TOMBSTONE_KEY` loses the link to earlier hashes, and a receipt or bank key version must stay configured while rows use it.
6. Note each step and its time in the log.

### B. Is it notifiable?

Report to the ICO unless the breach is **unlikely to result in a risk** to people's rights and freedoms. Tell the people affected without undue delay when the risk is **high**. For Flump, treat it as reportable when any of these left our control: names with balances, debts, income, pension or tax figures; tax receipts; bank tokens; email addresses with anything financial. Data that was encrypted under a key that did not leak usually lowers the risk. Record the decision and the reason either way, in the log entry.

### C. ICO report, filled in ahead

Report online at <https://ico.org.uk/for-organisations/report-a-breach/personal-data-breach/>, or by phone in office hours. If facts are missing at 72 hours, report what is known and say more will follow. Fields that do not change:

| Field                 | Answer                                                                                                                                                                                  |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Organisation          | The trading name and ICO registration number in `packages/business-details` (fill in at launch)                                                                                         |
| Contact for the ICO   | The owner, at the security mailbox (set at the custom domain step, SD8)                                                                                                                 |
| Kind of service       | Personal finance app holding self-entered and optionally bank-imported finances of UK adults                                                                                            |
| Data categories held  | Identity and contact (WorkOS account, email, display name); financial (accounts, balances, debts, income, pension, tax records, receipts); technical (audit events, rate-limit records) |
| Special category data | None collected on purpose; free-text notes could hold some                                                                                                                              |
| Security in place     | `docs/security/threat-model.md`, `docs/security/crypto-inventory.md`, TLS everywhere, field encryption for bank tokens and receipts, encrypted backups                                  |

Fields to fill on the day: what happened and how found; when it started and when found; categories and rough number of people and records; likely consequences; what was done to contain it (section A); whether people have been told, and if not, why.

### D. Telling users

Send from the product's own address, to the people affected only. Plain words, en-GB, no blame, no links that ask for a password. Template:

```text
Subject: Something went wrong with your Flump data

On <date> we found that <what happened, in one sentence>.
This affected <what data, in plain words>. It did not affect <what was safe>.
We have <what we did>. We have reported it to the Information Commissioner's Office.
You do not need to do anything. / We suggest you <one clear step>.
Flump will never ask for your password, a code or your bank login by email.
If you have questions, reply to this email.
```

### E. Tabletop exercise

Run once before public launch, then yearly (the E36 "done when" asks for one). Take 45 minutes, pick a scenario (for example "a backup file is posted publicly" or "an MCP token is found in a public paste"), and walk sections A to D on paper without changing anything. Write what was slow or unclear and fix this runbook in a PR. Log it below under "Tabletop exercises" in this format:

```text
### YYYY-MM-DD - tabletop - <scenario>
Took (minutes):
Steps that were unclear:
Changes made (PR link):
```

## Log template

Append under "Incidents" near the end of this file. No row data, user ids, emails or secrets.

```text
### YYYY-MM-DD HH:MM UTC - <short title> - P<n>
Noticed:            HH:MM (how: alert / user report / own check)
Harm stopped:       HH:MM (how)
Resolved:           HH:MM
Users affected:     <count or "unknown">
Data affected:      none / lost (RPO <n> min) / exposed (what kind)
Cause:
Fix (PR link):
ICO report decision (exposure only): reported HH:MM / not notifiable because ...
Follow-ups:
```

## Incidents

<!-- append new incidents below -->

## Tabletop exercises

<!-- append new tabletop entries below -->
