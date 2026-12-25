import { PRODUCT } from "@flump/product";
import { optionalEmail } from "../../mail/email-layout";
import type { EmailContent } from "../../mail/email-layout";

/**
 * Resend puts each person's own unsubscribe link here when it sends a Broadcast.
 * https://resend.com/docs/dashboard/broadcasts/introduction
 */
const RESEND_UNSUBSCRIBE_URL = "{{{RESEND_UNSUBSCRIBE_URL}}}";

/**
 * The email for news and offers. The owner sends each one as a Resend Broadcast, which adds the
 * one-click headers itself; Flump sends none. `bun run email:previews` writes the frame as a file
 * to paste into Resend (docs/runbooks/email.md, section 5).
 */
export function newsEmail(content: EmailContent) {
  return optionalEmail(content, {
    why: `You get this email because you asked for news and offers from ${PRODUCT.name}.`,
    stop: { label: "Stop these emails", href: RESEND_UNSUBSCRIBE_URL },
  });
}
