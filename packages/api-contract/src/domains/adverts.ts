import { z } from "zod";

/** GET, PUT and DELETE /advert response: the advert's name, or null when none is saved. */
export const AdvertResponse = z.strictObject({ advert: z.string().nullable() });
export type AdvertResponse = z.infer<typeof AdvertResponse>;

/** PUT /advert. `accepted`: they pressed "Accept"; false when not asked or not answered. */
export const SaveAdvertRequest = z.strictObject({
  advert: z.string().min(1).max(40),
  accepted: z.boolean(),
});
export type SaveAdvertRequest = z.infer<typeof SaveAdvertRequest>;

const Count = z.number().int().nonnegative();

/** GET /beta/admin/adverts: counts for each advert, admin only. */
export const AdvertReportResponse = z.strictObject({
  adverts: z.array(
    z.strictObject({ advert: z.string(), accounts: Count, setUps: Count, paying: Count }),
  ),
});
export type AdvertReportResponse = z.infer<typeof AdvertReportResponse>;
