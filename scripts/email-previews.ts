/**
 * Writes every email Flump can send as an HTML file, with sample details, to look at in a browser.
 * Sends nothing. The logo loads from this checkout, so it shows before the site has it.
 *
 *   bun run email:previews [folder]      (default: the system temporary folder)
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { EMAIL_LOGO_URL } from "../apps/backend/src/mail/email-layout";
import { welcomeEmail } from "../apps/backend/src/mail/welcome-email";
import { checkInReminderEmail } from "../apps/backend/src/modules/check-in-reminders/check-in-reminder-email";
import { legalNoticeEmail } from "../apps/backend/src/modules/legal-notices/legal-notice-email";
import { confirmNewsEmail } from "../apps/backend/src/modules/news-emails/confirm-email";
import { newsEmail } from "../apps/backend/src/modules/news-emails/news-frame";
import {
  cancelledEmail,
  reminderEmail,
  renewedEmail,
} from "../apps/backend/src/modules/plus-emails/plus-email-words";
import { emailChangedEmail } from "../apps/backend/src/modules/profile/email-changed-email";

const root = resolve(import.meta.dir, "..");
const out = resolve(process.argv[2] ?? join(tmpdir(), "flump-email-previews"));
const logo = `data:image/png;base64,${readFileSync(join(root, "apps/marketing/public/email/logo.png")).toString("base64")}`;

const plusPlan = {
  plan: "annual",
  people: 1,
  webOrigin: "https://app.example.invalid",
  today: "2028-01-04",
} as const;

const emails = {
  "plus-reminder": reminderEmail({
    ...plusPlan,
    renewsOn: "2028-01-15",
    amountDue: 4499,
    laterPrice: 4499,
    thenOn: "2029-01-15",
    previous: { amount: 4499, paidOn: "2027-01-15" },
  }),
  "plus-renewed": renewedEmail({ ...plusPlan, today: "2028-01-15", renewedOn: "2028-01-15" }),
  "plus-cancelled": cancelledEmail({ ...plusPlan, endsOn: "2028-01-15" }),
  "legal-change": legalNoticeEmail(
    "terms",
    {
      version: "0.0",
      effectiveFrom: "2027-01-15",
      summary: "An example of what a version changes.",
    },
    new Date("2027-01-01T12:00:00Z"),
  ),
  "check-in-reminder": checkInReminderEmail({
    month: "2027-01",
    webOrigin: "https://app.example.invalid",
    unsubscribeToken: "example",
  }),
  "email-changed": emailChangedEmail(new Date("2027-01-01T12:00:00Z")),
  welcome: welcomeEmail(2027),
  "news-confirm": confirmNewsEmail("https://app.example.invalid/email/confirm?token=example", 2027),
  news: newsEmail({
    subject: "Your headline here",
    blocks: [
      { text: "Say what is new, in a sentence or two." },
      { button: { label: "See what is new", href: "https://flump.io" } },
      { text: "An offer states its full price, what it renews at and when it ends." },
    ],
    year: 2027,
  }),
};

mkdirSync(out, { recursive: true });
// The news frame as Resend needs it, with the logo's real address.
writeFileSync(join(out, "news-for-resend.html"), emails.news.html);
for (const [name, email] of Object.entries(emails)) {
  writeFileSync(join(out, `${name}.html`), email.html.replaceAll(EMAIL_LOGO_URL, logo));
  writeFileSync(join(out, `${name}.txt`), email.text);
}
console.log(`Wrote ${Object.keys(emails).length} emails to ${out}`);
