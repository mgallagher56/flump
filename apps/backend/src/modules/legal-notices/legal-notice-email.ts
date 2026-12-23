import type { LegalNoticeDocument } from "@flump/api-contract";
import { BUSINESS_DETAILS, legalPage, SITE_ORIGINS, ukDate } from "@flump/business-details";
import type { LegalPageVersion } from "@flump/business-details";
import { PRODUCT } from "@flump/product";
import { serviceEmail } from "../../mail/email-layout";
import { longUkDate } from "../../mail/uk-date-words";

export interface LegalNoticeEmail {
  subject: string;
  text: string;
  html: string;
}

/** Where a person deletes their account: Settings, Data tab. */
const DELETE_ACCOUNT_URL = `${SITE_ORIGINS.app}/app/settings?tab=data`;

const WORDS: Record<LegalNoticeDocument, { subject: string; name: string; disagree: string }> = {
  terms: {
    subject: `Changes to ${PRODUCT.name}'s terms`,
    name: "terms of use",
    disagree: "If you do not agree to the new terms, you can delete your account",
  },
  privacy: {
    subject: `Changes to ${PRODUCT.name}'s privacy notice`,
    name: "privacy notice",
    disagree: "If you are not happy with the change, you can delete your account",
  },
};

/**
 * The legal change notice: plain en-GB, in the service version of the one email layout. A service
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

  return serviceEmail({
    subject: words.subject,
    blocks: [
      { text: "Hello," },
      {
        text: `We have updated ${PRODUCT.name}'s ${words.name}. Version ${version.version} ${upcoming ? "applies from" : "has applied since"} ${date}.`,
      },
      { lead: "What has changed:", text: version.summary },
      { link: { label: `Read the new ${words.name}`, href: url } },
      {
        text: `${words.disagree} ${upcoming ? "before then" : "at any time"}. Go to`,
        link: { label: "Settings, then Data", href: DELETE_ACCOUNT_URL },
      },
      { text: "Questions? Email us at", mailto: BUSINESS_DETAILS.supportEmail.value },
    ],
    year: Number(ukDate(now).slice(0, 4)),
  });
}
