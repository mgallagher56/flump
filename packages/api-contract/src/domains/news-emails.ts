import { PRODUCT } from "@flump/product";
import { z } from "zod";

/**
 * News and offers by email (22 Dec 2026): the mailing list. Opt-in only, behind the `mailingList`
 * rollout flag. The list itself is held at Resend; Flump keeps a record of each person's choice and
 * no email address (docs/audit/plans/email-and-mailing-list.md).
 */

/**
 * The wording a person agrees to, versioned: the server records the version with the consent and
 * refuses an opt-in that names another one. A change to any of the three strings is a new version.
 * Covers Flump's own news and prices only. The copy lives here only.
 */
export const NEWS_EMAIL_CONSENT = {
  version: "news-emails-1",
  label: `Email me about new features, releases and offers from ${PRODUCT.name}`,
  /** Under the sign-up box and the Settings switch. */
  hint: "Optional. You can stop these emails at any time, from a link in each one or in Settings.",
  /** Under the website's form, where there may be no account and so no Settings. */
  siteHint:
    "You can stop these emails at any time, from a link in each one. Our privacy notice says how we use your email address.",
} as const;

/** Where a person agreed. */
export const NewsEmailSource = z.enum(["sign_up", "settings", "site"]);
export type NewsEmailSource = z.infer<typeof NewsEmailSource>;

/** A Resend webhook delivery is a few hundred bytes. */
export const RESEND_WEBHOOK_MAX_BYTES = 64 * 1024;

const ConsentVersion = z.string().min(1).max(64);

/**
 * GET and PUT /news-emails response. `available`: the caller can join now; false hides the box and
 * the switch, unless `subscribed`, so that a person can always leave.
 */
export const NewsEmailsResponse = z.strictObject({
  available: z.boolean(),
  subscribed: z.boolean(),
});
export type NewsEmailsResponse = z.infer<typeof NewsEmailsResponse>;

/**
 * PUT /news-emails. Joining needs `consentVersion`, the version of the wording shown, and says
 * where the person was asked. Leaving needs nothing and always works.
 */
export const UpdateNewsEmailsRequest = z
  .strictObject({
    subscribed: z.boolean(),
    consentVersion: ConsentVersion.optional(),
    source: NewsEmailSource.exclude(["site"]).default("settings"),
  })
  .refine((v) => !v.subscribed || v.consentVersion !== undefined, {
    message: "consentVersion is required to join",
    path: ["consentVersion"],
  });
export type UpdateNewsEmailsRequest = z.input<typeof UpdateNewsEmailsRequest>;

/**
 * POST /news-emails/site-requests, public: the website's form. Adds nobody: it sends one email with
 * a confirm link. 204 whatever the address, on the list or not.
 */
export const RequestNewsEmailsRequest = z.strictObject({
  email: z.email().max(254),
  consentVersion: ConsentVersion,
});
export type RequestNewsEmailsRequest = z.infer<typeof RequestNewsEmailsRequest>;

/** POST /news-emails/confirm, public: the token from the confirm link. */
export const ConfirmNewsEmailsRequest = z.strictObject({
  token: z.string().min(1).max(2048),
});
export type ConfirmNewsEmailsRequest = z.infer<typeof ConfirmNewsEmailsRequest>;

export const ResendWebhookResponse = z.strictObject({ received: z.literal(true) });
export type ResendWebhookResponse = z.infer<typeof ResendWebhookResponse>;
