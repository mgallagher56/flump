import {
  BUSINESS_DETAILS,
  companyLine,
  legalPageLink,
  SITE_ORIGINS,
} from "@flump/business-details";
import { dark, light } from "@flump/tokens/native";
import type { NativeTheme } from "@flump/tokens/native";
import type { MailMessage } from "./mailer";

/**
 * The one look of every email Flump sends (docs/audit/plans/email-and-mailing-list.md). A message
 * is data; this file writes the plain text and the HTML from it, so the two say the same
 * things (the HTML also shows the subject as its heading when there is no other). Two versions:
 *
 * - `serviceEmail`: part of the service (a legal change, a welcome, a receipt). No unsubscribe
 *   link, and never any promotion.
 * - `optionalEmail`: mail a person chose to get. It cannot be built without the unsubscribe link and
 *   the line that says why they get it, and it sets the one-click headers (RFC 8058).
 *
 * Mail clients drop scripts, web fonts and most CSS, so the HTML is one table with inline styles.
 * The colours are the app's own tokens: light inline, dark in a media query for the clients that
 * read one. The logo is one file at one address for everyone, so it cannot tell us who opened it.
 */

/** The logo's address on the marketing site (`apps/marketing/public/email/logo.png`). */
export const EMAIL_LOGO_URL = `${SITE_ORIGINS.marketing}/email/logo.png`;

interface EmailLink {
  label: string;
  href: string;
}

/**
 * One paragraph: an optional bold lead-in, the words, then at most one link or address, last. In
 * plain text a link is written out after its label, alone at the end, so no full stop touches it.
 */
interface EmailParagraph {
  lead?: string;
  text?: string;
  link?: EmailLink;
  /** An address people can write to, in place of a link. */
  mailto?: string;
}

/** The email's button. At most one: an email has one thing to do. */
interface EmailButton {
  button: EmailLink;
}

export interface EmailContent {
  subject: string;
  /** The heading above the message. The subject when left out, and then not repeated as text. */
  heading?: string;
  blocks: ReadonlyArray<EmailParagraph | EmailButton>;
  /** The year in the company line. */
  year: number;
}

/** Why a person gets an optional email, and how they stop it. */
export interface EmailOptOut {
  /** "You get this email because you turned on check-in reminders." */
  why: string;
  /** "Stop these emails": its page turns that one kind of email off with no sign-in. */
  stop: EmailLink;
  /** The other place to turn it off, when there is one. */
  elsewhere?: string;
}

type EmailBodies = Pick<MailMessage, "subject" | "text" | "html">;

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const ink = light.colors;
const LINK = `color: ${ink.primary}; text-decoration: underline;`;

/** The dark look, for clients that read a media query; the rest keep the light one. */
function darkStyles({ colors }: NativeTheme): string {
  return [
    `.canvas { background-color: ${colors["surface.canvas"]} !important; }`,
    `.card { background-color: ${colors["surface.card"]} !important; border-color: ${colors.border} !important; }`,
    `.ink { color: ${colors["text.primary"]} !important; }`,
    `.quiet { color: ${colors["text.muted"]} !important; }`,
    `.link { color: ${colors.primary} !important; }`,
    `.button { background-color: ${colors["primary.solid"]} !important; color: ${colors["primary.foreground"]} !important; }`,
  ].join(" ");
}

const anchor = (link: EmailLink): string =>
  `<a class="link" href="${escapeHtml(link.href)}" style="${LINK}">${escapeHtml(link.label)}</a>`;

function paragraphText({ lead, text, link, mailto }: EmailParagraph): string {
  return [lead, text, link ? `${link.label}: ${link.href}` : undefined, mailto && `${mailto}.`]
    .filter(Boolean)
    .join(" ");
}

function paragraphHtml({ lead, text, link, mailto }: EmailParagraph): string {
  const words = [
    lead && `<strong>${escapeHtml(lead)}</strong>`,
    text && escapeHtml(text),
    // A link after other words ends their sentence; a link alone is not a sentence.
    link && `${anchor(link)}${text || lead ? "." : ""}`,
    mailto && `${anchor({ label: mailto, href: `mailto:${mailto}` })}.`,
  ];
  return words.filter(Boolean).join(" ");
}

function buttonHtml(button: EmailLink): string {
  // The padding and colour sit on a cell, because Outlook on Windows ignores padding on a link.
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 24px 0;"><tr><td class="button" bgcolor="${ink["primary.solid"]}" style="padding: 14px 24px; border-radius: 999px; background-color: ${ink["primary.solid"]}; font-family: ${FONT}; font-size: 16px; line-height: 1.5;"><a class="button" href="${escapeHtml(button.href)}" style="color: ${ink["primary.foreground"]}; font-weight: 600; text-decoration: none;">${escapeHtml(button.label)}</a></td></tr></table>`;
}

/** One line of the small print under the message. */
const small = (html: string): string => `<p style="margin: 0 0 12px;">${html}</p>`;

function render(content: EmailContent, optOut?: EmailOptOut): EmailBodies {
  const { subject, blocks, year } = content;
  const heading = content.heading ?? subject;
  const company = companyLine(year);
  const privacy = legalPageLink("privacy");
  const privacyLink = {
    label: privacy.title,
    href: `${SITE_ORIGINS.marketing}${privacy.path}`,
  };
  const support = BUSINESS_DETAILS.supportEmail.value;

  const body = blocks.map((block) =>
    "button" in block
      ? { text: `${block.button.label}: ${block.button.href}`, html: buttonHtml(block.button) }
      : {
          text: paragraphText(block),
          html: `<p style="margin: 0 0 16px;">${paragraphHtml(block)}</p>`,
        },
  );

  const text = [
    ...(heading === subject ? [] : [heading]),
    ...body.map((block) => block.text),
    // The link alone on its line, no full stop touching it, so a mail client links all of it.
    ...(optOut
      ? [
          [`${optOut.why} ${optOut.stop.label}:`, optOut.stop.href, optOut.elsewhere]
            .filter(Boolean)
            .join("\n"),
        ]
      : []),
    `--\n${company}\n${privacyLink.label}: ${privacyLink.href}\nSupport: ${support}\n`,
  ].join("\n\n");

  const html = `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(subject)}</title>
<style>:root { color-scheme: light dark; } @media (prefers-color-scheme: dark) { ${darkStyles(dark)} }</style>
</head>
<body class="canvas" style="margin: 0; padding: 0; background-color: ${ink["surface.canvas"]};">
<table class="canvas" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: ${ink["surface.canvas"]}; font-family: ${FONT};">
<tr><td align="center" style="padding: 32px 16px;">
<!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 560px;">
<tr><td class="ink" style="padding: 0 8px 20px; color: ${ink["text.primary"]}; font-family: ${FONT}; font-size: 20px; font-weight: 700; line-height: 40px;"><img src="${EMAIL_LOGO_URL}" width="40" height="40" alt="" style="vertical-align: middle; border: 0;"> <span style="vertical-align: middle;">${escapeHtml(BUSINESS_DETAILS.tradingName.value)}</span></td></tr>
<tr><td class="card ink" style="padding: 32px 28px 16px; border: 1px solid ${ink.border}; border-radius: 20px; background-color: ${ink["surface.card"]}; color: ${ink["text.primary"]}; font-family: ${FONT}; font-size: 16px; line-height: 1.5;">
<h1 style="margin: 0 0 16px; font-size: 24px; font-weight: 700; line-height: 1.25;">${escapeHtml(heading)}</h1>
${body.map((block) => block.html).join("\n")}
</td></tr>
<tr><td class="quiet" style="padding: 20px 8px 0; color: ${ink["text.muted"]}; font-family: ${FONT}; font-size: 13px; line-height: 1.5;">
${[
  ...(optOut
    ? [
        small(
          `${escapeHtml(optOut.why)} ${anchor(optOut.stop)}.${optOut.elsewhere ? ` ${escapeHtml(optOut.elsewhere)}` : ""}`,
        ),
      ]
    : []),
  small(escapeHtml(company)),
  small(`${anchor(privacyLink)} | ${anchor({ label: support, href: `mailto:${support}` })}`),
].join("\n")}
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>
`;
  return { subject, text, html };
}

/** An email that is part of the service: no unsubscribe link, and never any promotion. */
export function serviceEmail(content: EmailContent): EmailBodies {
  return render(content);
}

/** An email the person chose to get, with its way out in the body and in the headers (RFC 8058). */
export function optionalEmail(
  content: EmailContent,
  optOut: EmailOptOut,
): EmailBodies & { headers: Record<string, string> } {
  return {
    ...render(content, optOut),
    headers: {
      "List-Unsubscribe": `<${optOut.stop.href}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
