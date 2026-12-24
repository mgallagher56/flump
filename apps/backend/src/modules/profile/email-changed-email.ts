import { BUSINESS_DETAILS } from "@flump/business-details";
import { getUkCalendarDate } from "@flump/finance-engine";
import { serviceEmail } from "../../mail/email-layout";
import { longUkMoment } from "../../mail/uk-date-words";

/**
 * Tells the old address that it no longer signs in to the account. It never holds the new address:
 * whoever reads this mailbox may not be the person who made the change. The date and time are how
 * support finds the account, since Flump keeps neither address.
 */
export function emailChangedEmail(changedAt: Date) {
  return serviceEmail({
    subject: "Your Flump sign-in email was changed",
    blocks: [
      {
        text: `On ${longUkMoment(changedAt)} (UK time), the email address used to sign in to your Flump account was changed. This address no longer signs in to that account.`,
      },
      { text: "If you made this change, there is nothing you need to do." },
      {
        text: "If you did not make this change, someone else may have access to your account. Forward this email to us straight away. You can also write to us with the date and time above, at",
        mailto: BUSINESS_DETAILS.supportEmail.value,
      },
      { text: "We never ask for a password or a code by email." },
    ],
    year: Number(getUkCalendarDate(changedAt).slice(0, 4)),
  });
}
