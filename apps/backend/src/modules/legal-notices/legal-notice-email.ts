import type { LegalNoticeDocument } from "@flump/api-contract";
import {
  BUSINESS_DETAILS,
  companyLine,
  legalPage,
  SITE_ORIGINS,
  ukDate,
} from "@flump/business-details";
import type { LegalPageVersion } from "@flump/business-details";

export interface LegalNoticeEmail {
  subject: string;
  text: string;
  html: string;
}

/** `2026-12-25` as `25 December 2026`. */
export function longUkDate(isoDay: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${isoDay}T12:00:00Z`));
}

const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

/** Where a person deletes their account: Settings, Data tab. */
const DELETE_ACCOUNT_URL = `${SITE_ORIGINS.app}/app/settings?tab=data`;

const WORDS: Record<LegalNoticeDocument, { subject: string; name: string; disagree: string }> = {
  terms: {
    subject: "Changes to Flump's terms",
    name: "terms of use",
    disagree: "If you do not agree to the new terms, you can delete your account",
  },
  privacy: {
    subject: "Changes to Flump's privacy notice",
    name: "privacy notice",
    disagree: "If you are not happy with the change, you can delete your account",
  },
};

/**
 * The legal change notice: plain en-GB, plain text with the same words as simple HTML. A service
 * message (it tells people about the contract they have with Flump), so it carries no unsubscribe
 * link, but it says how to reach support. Holds no personal data: every person gets the same
 * words, so the address never enters the body.
 */
export function legalNoticeEmail(
  document: LegalNoticeDocument,
  version: LegalPageVersion & { summary: string },
  now: Date,
): LegalNoticeEmail {
  const words = WORDS[document];
  const page = legalPage(document);
  const url = `${SITE_ORIGINS.marketing}${page.path}`;
  const date = longUkDate(version.effectiveFrom);
  const upcoming = version.effectiveFrom > ukDate(now);
  const support = BUSINESS_DETAILS.supportEmail.value;

  const paragraphs: Array<{ text: string; html: string }> = [
    { text: "Hello,", html: "Hello," },
    {
      text: `We have updated Flump's ${words.name}. Version ${version.version} ${upcoming ? "applies from" : "has applied since"} ${date}.`,
      html: `We have updated Flump's ${words.name}. Version ${escapeHtml(version.version)} ${upcoming ? "applies from" : "has applied since"} ${date}.`,
    },
    {
      text: `What has changed: ${version.summary}`,
      html: `<strong>What has changed:</strong> ${escapeHtml(version.summary)}`,
    },
    {
      text: `Read the new ${words.name}: ${url}`,
      html: `<a href="${url}">Read the new ${words.name}</a>`,
    },
    {
      text: `${words.disagree} ${upcoming ? "before then" : "at any time"}. Go to Settings, then Data: ${DELETE_ACCOUNT_URL}`,
      html: `${words.disagree} ${upcoming ? "before then" : "at any time"}. Go to <a href="${DELETE_ACCOUNT_URL}">Settings, then Data</a>.`,
    },
    {
      text: `Questions? Email us at ${support}.`,
      html: `Questions? Email us at <a href="mailto:${support}">${support}</a>.`,
    },
  ];
  const footer = companyLine(Number(ukDate(now).slice(0, 4)));

  const text = `${paragraphs.map((p) => p.text).join("\n\n")}\n\n--\n${footer}\n`;
  const html = [
    "<!DOCTYPE html>",
    '<html lang="en-GB"><body style="font-family: sans-serif; line-height: 1.5;">',
    ...paragraphs.map((p) => `<p>${p.html}</p>`),
    `<p style="font-size: 12px;">${escapeHtml(footer)}</p>`,
    "</body></html>",
  ].join("\n");
  return { subject: words.subject, text, html };
}
