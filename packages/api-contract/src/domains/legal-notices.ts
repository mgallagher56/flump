import { z } from "zod";

/**
 * Legal change emails (20 Dec 2026). The terms of use promise an email about any change that is
 * more than a wording fix; the owner (an admin in `BETA_ADMIN_USER_IDS`) sends it from Settings >
 * Security. Admin only: everyone else gets the 404 of an unknown route.
 */

/** The documents a notice can be about. */
export const LegalNoticeDocument = z.enum(["terms", "privacy"]);
export type LegalNoticeDocument = z.infer<typeof LegalNoticeDocument>;

/**
 * POST /beta/admin/legal-notices. `dryRun: true` sends nothing and only counts. A real send emails
 * one batch about the newest version of `document` and says how many are left; send again to
 * carry on (each person is emailed once per version, so a repeat or a resumed send is safe).
 */
export const SendLegalNoticesRequest = z.strictObject({
  document: LegalNoticeDocument,
  dryRun: z.boolean(),
});
export type SendLegalNoticesRequest = z.infer<typeof SendLegalNoticesRequest>;

/**
 * POST /beta/admin/legal-notices response. `pending` is the people still to be emailed before this
 * call: everyone who agreed to the terms, minus those already emailed about this version and those
 * who already agreed to it (terms) or were shown it (privacy). Some of them may have no address at
 * WorkOS, so `pending` is an upper bound. `remaining` is the same count after this call. `skipped`:
 * no address (recorded, so they leave `remaining`), or the account is being deleted. `failed`: the
 * email provider was busy (they stay in `remaining`) or refused the address (recorded, so they
 * leave it).
 */
export const SendLegalNoticesResponse = z.strictObject({
  document: LegalNoticeDocument,
  version: z.string(),
  /** The UK date the version applies from, `YYYY-MM-DD`. */
  effectiveFrom: z.string(),
  /** The change in one line, as the email words it; null when the version has none. */
  summary: z.string().nullable(),
  /** False while RESEND_API_KEY or MAIL_FROM is unset: nothing can be sent. */
  mailConfigured: z.boolean(),
  dryRun: z.boolean(),
  pending: z.number().int().nonnegative(),
  sent: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  remaining: z.number().int().nonnegative(),
});
export type SendLegalNoticesResponse = z.infer<typeof SendLegalNoticesResponse>;
