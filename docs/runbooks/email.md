# Email runbook

Flump's own email goes through [Resend](https://resend.com), over its HTTPS API (approved by the owner on 20 December 2026). It sends the legal change notice, which the terms promise for any change that is more than a wording fix; the monthly check-in reminder, which is off until the owner turns it on (section 3); and a notice to the old address when someone changes the email they sign in with (`email-changed-email.ts`). WorkOS sends the code that change needs, to the new address. WorkOS still sends the sign-in mail and Stripe still sends receipts and renewal reminders.

Every email has the one layout in `apps/backend/src/mail/email-layout.ts`, with the company details the law asks for in its footer. `serviceEmail` is for mail that is part of the service (no unsubscribe link, never any promotion). `optionalEmail` is for mail a person chose to get, and cannot be built without a way to stop it. To see every email in a browser without sending one, run `bun run build --filter=@flump/tokens --filter=@flump/business-details`, then `bun run email:previews`. The logo is `apps/marketing/public/email/logo.png`: while the marketing site asks for a sign-in (the preview gate), mail apps cannot load it and show only the name beside it. A welcome email is written (`welcome-email.ts`) and nothing sends it: the privacy notice needs a line for it first.

Code: `apps/backend/src/mail/` (the mailer and the layout), `apps/backend/src/modules/legal-notices/` (the notice), `apps/backend/src/modules/check-in-reminders/` (the reminders) and `apps/backend/src/modules/news-emails/` (the news list). Variables: `docs/runbooks/staging.md` section 4.1.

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

1. Publish the new terms or privacy version first: a new entry at the top of its `history` in `packages/business-details/src/legalPages.ts`, the same version in `legalVersions.ts` beside it, and its change line in `packages/business-details/src/legalChangeSummaries.ts` (kept apart so the marketing site does not bundle it). The send refuses a version with no summary. The email carries the change lines of every version that applies on the newest one's date, oldest first. **Known gap, fix before Flump has real users:** a version with an earlier date that was published since the last send is in no email. Until then, word the newest version's change line to carry it.
2. Sign in as an admin (`BETA_ADMIN_USER_IDS`) and open Settings > Security > "Legal change emails".
3. Pick the document and choose "Check who gets it". This sends nothing and shows how many people are due the email.
4. Choose "Send", then confirm. Each send emails one batch (up to 20 people, paced under Resend's 2 requests a second). Send again until nobody is left.

Each person gets one email per version. A repeated or interrupted send skips everyone already emailed, and the Idempotency-Key header stops Resend sending a message twice after a timeout or a crash (a person claimed but not marked sent is retried with the same key). People with no address at WorkOS, or whose address Resend refuses, are recorded and leave the count. If Resend refuses the send itself (a bad key, or the domain not verified), the batch stops and Settings says so: fix the key or the domain, then send again. Accounts being deleted, or already deleted, are skipped. Addresses come from WorkOS at send time and are never stored or logged.

## 3. Monthly check-in reminders (off until the owner turns them on)

People who turn on "Email me a reminder" in Settings get one email a month, on or after their check-in day, if they have not done that month's check-in yet (E30 PR3). The email has no figures in it, and has a one-click unsubscribe link and the `List-Unsubscribe` and `List-Unsubscribe-Post` headers (RFC 8058). Opting in never sends an email the same day.

Reminders are off unless both are true:

- the mailer is set up (`RESEND_API_KEY` and `MAIL_FROM`, section 1), and
- `CHECK_IN_REMINDERS_ENABLED=true` on the backend service.

`WEB_ORIGIN` must also be the web app origin (for example `https://app.flump.io`), because every email links to the check-in and to the unsubscribe page there. While any of these is missing, nobody sees the switch and nothing is sent. The switch is read at each check, so no code change is needed to turn it on or off.

This switch honours E30 O2: no reminders until the PECR opinion lands. Before turning it on, check:

1. The PECR opinion on reminder emails has landed and allows them, including for existing beta users who opt in.
2. The switch wording and the email wording have their independent copy sign-off (given by the Fable decider, 20 December 2026: `CHECK_IN_REMINDER_CONSENT` in `packages/api-contract/src/domains/check-in-reminders.ts`, and `check-in-reminder-email.ts`). A change to the switch wording needs a new consent version.
3. The privacy notice names check-in reminder emails and the consent record (docs/legal/data-map.md).
4. Resend's domain is verified and a legal change notice has been sent successfully, so the key and domain are known to work.
5. `WEB_ORIGIN` is set, and `https://<web origin>/email/unsubscribe` opens.

How it runs: each backend instance checks every 15 minutes (the first check a few minutes after boot), under a Postgres advisory lock so only one instance sends. Emails go out between 09:00 and 20:00 London time, up to 200 a run, paced under Resend's rate. Each person gets at most one reminder per London month (`check_in_reminder_sends`). If Resend refuses the send itself, the run stops and logs `stopped=mail_rejected`; it tries again at the next check. Logs hold counts and error kinds only, never addresses, ids or tokens.

To stop reminders at once, set `CHECK_IN_REMINDERS_ENABLED=false`. People's choices are kept, and the switch disappears from Settings until it is on again.

## 4. Flump Plus emails

Flump sends its own emails about plans paid for through Stripe: reminders before a renewal, a notice when a yearly plan renews and a notice when somebody cancels. The UK subscription rules in force from 1 January 2027 set what they say. Stripe's own renewal email does not say all of it, so leave "Send emails about upcoming renewals" off in Stripe, under Settings > Billing > Subscriptions and emails. The App Store and Google Play run the plans they sell, so Flump sends nothing for those.

- They go once `RESEND_API_KEY`, `MAIL_FROM`, `WEB_ORIGIN` and the Stripe variables are set. Nothing else switches them on, and nobody can opt out, because the law asks for them.
- **Set the mail variables before Flump Plus opens to everyone.** The order form promises the reminders.
- A yearly plan gets a reminder 21 to 40 days before it renews and another 7 to 14 days before. A monthly plan gets one about every six months, 7 to 14 days before a payment. If mail was down, a late one still goes until the day before. The days are in `apps/backend/src/billing/renewal-reminders.ts`, and the order form states them, so change both together.
- When somebody asks for a refund within 14 days of a yearly renewal, refund that payment in full in Stripe and cancel the plan at once.
- To see who got what, read `plus_emails`. It holds no address. A row with no `outcome` is waiting.

## 5. News and offers by email (off until the owner opens it)

People who ask get emails about new features, releases and offers. The list is a Resend segment; Flump keeps each person's choice and never their address. Design: `docs/audit/plans/email-and-mailing-list.md`. Free up to 1,000 contacts.

Set up, once:

1. In Resend, open Audience and create a segment named "News and offers". Copy its id.
2. Create a second API key with "Full access", named "flump-contacts". The key from section 1 can only send.
3. Under Webhooks, add `https://api.flump.io/webhooks/resend` with the events `contact.updated` and `contact.deleted`. Copy the signing secret.
4. Under Domains, `flump.io`, check that open tracking and click tracking are off. The privacy notice says Flump does not record either.
5. In Railway, on the backend service, set `RESEND_CONTACTS_API_KEY`, `RESEND_NEWS_SEGMENT_ID` and `RESEND_WEBHOOK_SECRET`, and check that `WEB_ORIGIN` is set.
6. Check that Resend's data processing agreement covers contact lists, and that privacy notice 0.13 is in force (5 January 2027).
7. Turn the `mailingList` area to Testers, join and leave from Settings, and check the contact in Resend each time. Unsubscribe from a test Broadcast and check that Settings shows the switch off. Then turn it On. The website form works only when it is On.

Send one:

1. Run `bun run email:previews` and open `news-for-resend.html` in the folder it names.
2. In Resend, create a Broadcast to the segment, choose HTML, and paste the file. Change the words between the logo and the line "You get this email because". Leave `{{{RESEND_UNSUBSCRIBE_URL}}}` as it is: it becomes each person's own link, and every email must have one.
3. An offer states its full price, what it renews at and when it ends. No other company's offers.
4. Send a test to yourself, then send.

Never add or import contacts by hand in Resend: Flump has no record that they agreed. If the backend logs "contacts at Resend have no record in Flump", find out how they got there and remove them. It also logs an error from 800 contacts: the free plan ends at 1,000, and nothing upgrades by itself.

A link in the confirm email stops working if `MCP_AUDIT_HMAC_KEY` changes, and so does matching a website sign-up to an account made later. Those people can still leave by the link in each email.

## 6. A reply that says "I did not change my email"

The notice to the old address asks people to forward it to support. A reply alone must not move an account: whoever reads an old mailbox (a former employer, say) gets the same notice.

1. Find the `user.email_changed` row in `audit_events` at the date and time in the notice.
2. In Resend's log, check that the notice at that time went to the address the person writes from.
3. Only then act on the account in WorkOS.

The notice can be missed, and so can the audit row, so a missing row does not prove that nothing changed. If step 1 finds none, look at the person in WorkOS.

- **Mail trouble:** Flump tries the notice three times over about 17 seconds (once if the address is refused), then logs `Email change notice not sent`. The audit row is there.
- **WorkOS trouble:** when WorkOS does not say whether the change was made, Flump looks again for about three minutes. If it still cannot tell, it logs `Email change with a lost answer: the address could not be checked`, with no notice and no row.
- **A restart** during either loses the notice, since the old address is held only in memory.
