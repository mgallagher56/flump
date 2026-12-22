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

const root = resolve(import.meta.dir, "..");
const out = resolve(process.argv[2] ?? join(tmpdir(), "flump-email-previews"));
const logo = `data:image/png;base64,${readFileSync(join(root, "apps/marketing/public/email/logo.png")).toString("base64")}`;

const emails = {
  "legal-change": legalNoticeEmail(
    "terms",
    {
      version: "0.0",
      updated: "1 January 2027",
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
  welcome: welcomeEmail(2027),
};

mkdirSync(out, { recursive: true });
for (const [name, email] of Object.entries(emails)) {
  writeFileSync(join(out, `${name}.html`), email.html.replaceAll(EMAIL_LOGO_URL, logo));
  writeFileSync(join(out, `${name}.txt`), email.text);
}
console.log(`Wrote ${Object.keys(emails).length} emails to ${out}`);
