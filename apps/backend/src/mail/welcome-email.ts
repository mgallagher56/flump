import { BUSINESS_DETAILS, SITE_ORIGINS } from "@flump/business-details";
import { PRODUCT } from "@flump/product";
import { serviceEmail } from "./email-layout";

/**
 * The email for a new account. A service message, so it says nothing about features, prices or the
 * mailing list. The words are signed off (Fable decider, 22 December 2026). Nothing sends it yet:
 * the privacy notice needs a line for it first.
 */
export function welcomeEmail(year: number) {
  return serviceEmail({
    subject: `Your ${PRODUCT.name} account is ready`,
    heading: `Welcome to ${PRODUCT.name}`,
    blocks: [
      { text: `Your ${PRODUCT.name} account is set up with this email address.` },
      { button: { label: `Open ${PRODUCT.name}`, href: `${SITE_ORIGINS.app}/app` } },
      {
        text: "You can download a copy of your data or delete your account at any time, in Settings.",
      },
      {
        text: "If you did not make this account, or you need help, email",
        mailto: BUSINESS_DETAILS.supportEmail.value,
      },
      { text: "We send this email once, to every new account." },
    ],
    year,
  });
}
