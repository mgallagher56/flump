import { PRODUCT } from "@flump/product";
import { optionalEmail } from "../../mail/email-layout";
import type { MailMessage } from "../../mail/mailer";

export type CheckInReminderEmail = Pick<MailMessage, "subject" | "text" | "html" | "headers">;

export interface CheckInReminderEmailInput {
  /** The Europe/London month the reminder is for, "YYYY-MM". */
  month: string;
  /** The web app's origin (WEB_ORIGIN), with no trailing slash. */
  webOrigin: string;
  /** The person's unsubscribe link secret. Goes into the link only, never a log. */
  unsubscribeToken: string;
}

/** "2026-12" as "December 2026". */
export function longMonth(month: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(new Date(`${month}-15T12:00:00Z`));
}

/** The page that turns reminders off: a GET shows a button, never unsubscribes by itself. */
export function unsubscribeUrl(webOrigin: string, token: string): string {
  return `${webOrigin}/email/unsubscribe?token=${encodeURIComponent(token)}`;
}

/**
 * The monthly check-in reminder (E30 PR3): plain en-GB, in the optional version of the one email
 * layout. It carries no figures and no account data (D12), and no streak or "overdue" wording (D11).
 * Every person gets the same words apart from the unsubscribe link, which also goes in the
 * `List-Unsubscribe` header with RFC 8058's one-click `List-Unsubscribe-Post`. The copy is signed
 * off (Fable decider, 20 Dec 2026).
 */
export function checkInReminderEmail({
  month,
  webOrigin,
  unsubscribeToken,
}: CheckInReminderEmailInput): CheckInReminderEmail {
  return optionalEmail(
    {
      subject: "Your monthly check-in",
      blocks: [
        {
          text: `Your monthly check-in is ready. When you have a few minutes, open ${PRODUCT.name} to update your balances for ${longMonth(month)}.`,
        },
        {
          button: {
            label: "Open your check-in",
            href: `${webOrigin}/app/accounts/history?checkIn=1`,
          },
        },
      ],
      year: Number(month.slice(0, 4)),
    },
    {
      why: "You get this email because you turned on check-in reminders.",
      stop: { label: "Stop these emails", href: unsubscribeUrl(webOrigin, unsubscribeToken) },
      elsewhere: "You can also turn them off in Settings.",
    },
  );
}
