import { z } from "zod";

/**
 * The advert that brought somebody to their account (26 Dec 2026). Kept only while they have not
 * said no; they can take it away in Settings, under "Privacy choices".
 */

/** GET, PUT and DELETE /advert response: the advert's name, or null when none is saved. */
export const AdvertResponse = z.strictObject({ advert: z.string().nullable() });
export type AdvertResponse = z.infer<typeof AdvertResponse>;

/**
 * PUT /advert, right after somebody first agrees to the terms. `accepted`: they pressed "Accept"
 * when the website asked; false when they were not asked or did not answer. A name that is not one of
 * our adverts' saves nothing, and neither does an account that has agreed to the terms before.
 */
export const SaveAdvertRequest = z.strictObject({
  advert: z.string().min(1).max(40),
  accepted: z.boolean(),
});
export type SaveAdvertRequest = z.infer<typeof SaveAdvertRequest>;

const Count = z.number().int().nonnegative();

/**
 * GET /beta/admin/adverts, admin only: for each advert's name, the accounts that came from it, how
 * many of those finished set-up, and how many pay for the paid plan now. Counts only, no person.
 */
export const AdvertReportResponse = z.strictObject({
  adverts: z.array(
    z.strictObject({ advert: z.string(), accounts: Count, setUps: Count, paying: Count }),
  ),
});
export type AdvertReportResponse = z.infer<typeof AdvertReportResponse>;
