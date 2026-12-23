import { PRODUCT } from "@flump/product";
import { serviceEmail } from "../../mail/email-layout";
import { CONFIRM_LINK_DAYS } from "./confirm-link";

/**
 * Sent once to an address typed into the website's form, to check that it belongs to the person
 * who typed it. The words are signed off (Fable decider, 22 December 2026).
 */
export function confirmNewsEmail(confirmUrl: string, year: number) {
  return serviceEmail({
    subject: `Confirm your email for ${PRODUCT.name} news and offers`,
    heading: "Confirm your email address",
    blocks: [
      {
        text: `Someone asked us to send ${PRODUCT.name} news and offers to this address. If that was you, select the button below, then confirm on the page that opens.`,
      },
      { button: { label: "Confirm my email", href: confirmUrl } },
      {
        text: `The link works for ${CONFIRM_LINK_DAYS} days. If it was not you, ignore this email. You will not be added to the list.`,
      },
    ],
    year,
  });
}
