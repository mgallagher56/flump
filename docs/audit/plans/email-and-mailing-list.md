# Email layout and mailing list

Status: design, 22 December 2026. The owner asked for both that day.

Decisions: accepted on 22 December 2026 (the consent wording with offers; the privacy notice covers the list in version 0.13, from 5 January 2027).

## 1. One layout for every email Flump sends

`apps/backend/src/mail/email-layout.ts` holds one function that takes a message as data (a heading, blocks of words, at most one button) and gives the subject, the plain text and the HTML, so both bodies carry the same words. It has two versions, and the type decides which:

- **Service**: legal change notices, a welcome, Flump Plus receipts. No unsubscribe link, because the email is part of the service.
- **Optional**: check-in reminders and news. It cannot be built without an unsubscribe address and the line that says why the person gets it. It sets `List-Unsubscribe` and `List-Unsubscribe-Post` (RFC 8058).

Both end with the company line (`companyLine`), a privacy notice link and the support address.

Look: the light Mint colours from `@flump/tokens` (Midnight where a mail app follows a dark setting), one column of at most 560 px, system fonts, the logo above the message, and one button. The logo is one PNG on the marketing site, the same address in every email, so opening an email tells us nothing about who opened it. No other image, no web font, no script, no open or click tracking.

## 2. Templates

| Email              | Version  | State                                                             |
| ------------------ | -------- | ----------------------------------------------------------------- |
| Legal change       | Service  | Sent by the owner from Settings. Same words, new layout                  |
| Check-in reminder  | Optional | Off. Same signed words, new layout                         |
| Confirm your email | Service  | New, for the site form (section 3)                                |
| News               | Optional | New: a frame the owner fills in at Resend for each send           |
| Welcome            | Service  | New template, sent by nothing until the owner asks for it         |
| Flump Plus receipt | Service  | Later. Stripe and the stores send receipts today                  |

## 3. The mailing list

One rollout area, `mailingList`, off. While it is off there is no form, box or Settings switch, and nothing is sent to Resend's contact list.

**Joining.**

- **At sign-up:** an unticked box on the first-time terms page, in its own group marked "Optional", apart from the agreement line. The button works the same either way. Someone asked again after a terms change never sees it.
- **In Settings**, web and phone: a switch, off until turned on.
- **On the site:** a "News by email" link in the footer opens `/email/news` in the web app, a page with one email field. The form lives in the app, like the calculators and the money guides, so the site's content policy and the app's cross-site check stay as they are. The person then gets one email with a confirm link. They join only by pressing the button on the page it opens, so nobody can sign up someone else. Until then Flump keeps a keyed one-way code of the address for a day, to send one confirm email a day, and Resend has its own record of that email.

**What is kept.** One row per member: the wording version agreed to, when, where (`sign_up`, `settings`, `site`), when and how they left, and Resend's contact id. No email address is stored in Flump's database: the address goes to Resend, which holds the list. Account holders' addresses are read from WorkOS at the time. A website sign-up's row also holds a keyed one-way code of its address. When a person opens Settings, changes the choice or deletes their account, and before their address goes to Resend, the same code is made from their verified sign-in address, and a row that matches becomes theirs. The later of the two choices stands, so a stop on the website sign-up is never undone by the account. An account can join only with a verified address. No address of a person without an account goes to WorkOS.

**Leaving.** The link in every email, the mail app's own unsubscribe button, or the Settings switch. All take effect at once and need no sign-in. Resend reports an unsubscribe by webhook (`contact.updated`), and a check every six hours catches any report that was lost, so the Settings switch shows the same answer. Resend's "unsubscribed" always wins. A person who left is never added again except by their own new choice.

**After leaving**, the row and the Resend contact stay for 12 months so the person is not emailed again, then the retention job removes both. An account holder's row stays until the account is deleted.

**Deleting an account** deletes the row and the Resend contact, through a retry queue like `revenuecat_customer_deletions`. If Resend's answer to a join is lost and the account is deleted before the next try, minutes later, Flump does not know the contact: the regular check reports it in the logs, and the owner removes it (`docs/runbooks/email.md`, section 5).

**Sending.** The owner writes and sends each email as a Resend Broadcast from the news frame. Flump sends none by itself.

**Abuse of the site form.** Limits per internet address (5 an hour, 10 a day), one confirm email per address a day, and a daily ceiling below Resend's free 100 emails a day, so the form cannot use up the allowance legal notices need. The page answers the same words whether or not the address is already on the list.

**Cost.** None at first: Resend's free plan holds 1,000 marketing contacts. Above that it is 40 US dollars a month for 5,000 (Resend's pricing page, read 22 December 2026). Nothing upgrades by itself.

**Owner steps before it opens:** a second Resend key that can manage contacts (today's can only send), a Resend webhook and its secret, and the rollout switch.

## 4. Consent wording

One text for the box, the switch and the form, with a version stored beside each consent, as `CHECK_IN_REMINDER_CONSENT` does.

- Label: "Email me about new features, releases and offers from Flump"
- Hint, box and switch: "Optional. You can stop these emails at any time, from a link in each one or in Settings."
- Hint, site form: "You can stop these emails at any time, from a link in each one. Our privacy notice says how we use your email address."

It covers Flump's own news and prices only: no other company's offers, no sharing of the list. The owner chose this wording, with offers, on 22 December 2026.

The wording, the privacy text, the confirm email and the welcome email were approved with conditions by an independent Fable decider (`fable-decider`, 22 December 2026). Fable is an AI model, not a solicitor. The conditions not already above:

- The box reverses round 6 of `docs/legal/legal-pages-review.md` ("no marketing consent" on the terms page), so round 25 there records it. The box sits above the agreement line, and is never ticked for the person, even after an error.
- Open and click tracking stay off, on the Resend domain and on each Broadcast.
- The confirm link is signed, works once and lasts 7 days. After any later choice by the person it changes nothing. The exception is a link used again within 7 days when Flump no longer has a record that names the address: after the account was deleted, or when an account holder has left and Resend has lost the contact. It takes the person's own press of the button.
- Leaving the news list never changes check-in reminders, or the other way round.
- The owner is told at 800 contacts. An offer states its full price and term.
- A changed sign-in address is followed at the next check, and the old one is deleted at Resend. Only an address WorkOS reports as verified is matched to a website sign-up.
- `data-map.md` and `app-store-privacy-labels.md` change with the build.

## 5. Privacy notice

A section "News and offers by email", a line under Resend, a line on how long it is kept, and the right to withdraw. Lawful basis: consent. It is part of version 0.13, which was not yet released, so people read one new notice on 5 January 2027 (owner, 22 December 2026). It must be in force before the area opens.

## 6. Pull requests

1. The layout, the logo file, the two existing emails moved onto it, the welcome email, the brand book section.
2. Backend: the table, the routes, Resend contacts, the webhook, erasure, the confirm email, the news frame, the rollout area, the data map. The privacy notice and the record of processing go first, in a pull request of their own, to make the release due by 29 December.
3. Web: the sign-up box, the Settings switch, the confirm and unsubscribe pages. Phone: the Settings switch. Site: the form.
