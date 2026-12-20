# Email runbook

Flump's own email goes through [Resend](https://resend.com), over its HTTPS API (approved by the owner on 20 December 2026). Today it sends one kind of message: the legal change notice, which the terms promise for any change that is more than a wording fix. WorkOS still sends the sign-in mail and Stripe still sends receipts and renewal reminders.

Code: `apps/backend/src/mail/` (the mailer) and `apps/backend/src/modules/legal-notices/` (the notice). Variables: `docs/runbooks/staging.md` section 4.1.

## 1. Owner checklist: turn email on

1. Create a Resend account for Flump, with two-factor sign-in on.
2. In Resend, go to Domains and add `flump.io`. Resend asks for records on a sending subdomain (for example `send.flump.io`): DKIM (a TXT record at `resend._domainkey`), and an SPF TXT record and an MX record on the sending subdomain for bounces.
3. In Cloudflare DNS for `flump.io`, add only the records Resend lists, exactly as shown:
   - Keep the apex MX records for Cloudflare Email Routing. They receive mail for `support@`, `hello@` and the other addresses, and must stay.
   - Keep the one DMARC record at `_dmarc.flump.io` (today `p=reject`). Do not add a second DMARC record: two records make receivers ignore both. Resend's DKIM passes DMARC alignment on `flump.io`, so `p=reject` can stay.
   - Do not change the apex SPF record. Resend's SPF goes on the sending subdomain only.
4. Wait for Resend to show the domain as verified.
5. In Resend, create an API key with "Sending access" only, limited to `flump.io`.
6. In Railway, on the backend service (production), set:
   - `RESEND_API_KEY`: the key from step 5.
   - `MAIL_FROM`: `Flump <hello@flump.io>`.
7. Redeploy the backend. Settings > Security > "Legal change emails" should no longer say that email is not set up.

Unset either variable to turn email off again. The backend never fails to start over email: a missing or malformed value logs one warning naming the variable, and the send answers 503 `mail_not_configured`.

## 2. Sending a legal change notice

1. Publish the new terms or privacy version first: a new entry at the top of its `history` in `packages/business-details/src/index.ts`, with `summary` set to the page's change line. The send refuses a version with no summary.
2. Sign in as an admin (`BETA_ADMIN_USER_IDS`) and open Settings > Security > "Legal change emails".
3. Pick the document and choose "Check who gets it". This sends nothing and shows how many people are due the email.
4. Choose "Send", then confirm. Each send emails one batch (up to 20 people, paced under Resend's 2 requests a second). Send again until nobody is left.

Each person gets one email per version. A repeated or interrupted send skips everyone already emailed, and the Idempotency-Key header stops Resend sending a message twice after a timeout or a crash (a person claimed but not marked sent is retried with the same key). People with no address at WorkOS, or whose address Resend refuses, are recorded and leave the count. If Resend refuses the send itself (a bad key, or the domain not verified), the batch stops and Settings says so: fix the key or the domain, then send again. Accounts being deleted, or already deleted, are skipped. Addresses come from WorkOS at send time and are never stored or logged.

## 3. Stripe renewal reminders

Stripe emails renewal reminders itself; Flump needs no code for them. Turn them on in the Stripe dashboard: Settings > Billing > Subscriptions and emails, then "Send emails about upcoming renewals". Set how many days before renewal under "Upcoming renewal events".
