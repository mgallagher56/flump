import { companyLine } from "@flump/business-details";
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

const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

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
 * The monthly check-in reminder (E30 PR3): plain en-GB, plain text with the same words as simple
 * HTML. It carries no figures and no account data (D12), and no streak or "overdue" wording (D11).
 * Every person gets the same words apart from the unsubscribe link, which also goes in the
 * `List-Unsubscribe` header with RFC 8058's one-click `List-Unsubscribe-Post`. The copy is signed
 * off (Fable decider, 20 Dec 2026).
 */
export function checkInReminderEmail({
  month,
  webOrigin,
  unsubscribeToken,
}: CheckInReminderEmailInput): CheckInReminderEmail {
  const checkInUrl = `${webOrigin}/app/accounts/history?checkIn=1`;
  const stopUrl = unsubscribeUrl(webOrigin, unsubscribeToken);
  const when = longMonth(month);
  const footer = companyLine(Number(month.slice(0, 4)));

  const body = `Your monthly check-in is ready. When you have a few minutes, open Flump to update your balances for ${when}.`;
  const why = "You get this email because you turned on check-in reminders.";
  const settings = "You can also turn them off in Settings.";

  const text = [
    body,
    `Open your check-in: ${checkInUrl}`,
    // The link alone on its line, no full stop touching it, so a mail client links all of it.
    `${why} Stop these emails:\n${stopUrl}\n${settings}`,
    `--\n${footer}\n`,
  ].join("\n\n");
  const html = [
    "<!DOCTYPE html>",
    '<html lang="en-GB"><body style="font-family: sans-serif; line-height: 1.5;">',
    `<p>${escapeHtml(body)}</p>`,
    `<p><a href="${escapeHtml(checkInUrl)}">Open your check-in</a></p>`,
    `<p style="font-size: 12px;">${escapeHtml(why)} <a href="${escapeHtml(stopUrl)}">Stop these emails</a>. ${escapeHtml(settings)}</p>`,
    `<p style="font-size: 12px;">${escapeHtml(footer)}</p>`,
    "</body></html>",
  ].join("\n");
  return {
    subject: "Your monthly check-in",
    text,
    html,
    headers: {
      "List-Unsubscribe": `<${stopUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
