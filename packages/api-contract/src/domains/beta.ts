import { z } from "zod";

/** GET /beta/admin: 200 for an admin, the same 404 as an unknown route for anyone else. */
export const BetaAdminStatusResponse = z.strictObject({
  admin: z.literal(true),
});
export type BetaAdminStatusResponse = z.infer<typeof BetaAdminStatusResponse>;

/** DELETE /beta/admin/feedback/:id */
export const BetaAdminDeleteResponse = z.strictObject({
  success: z.literal(true),
});
export type BetaAdminDeleteResponse = z.infer<typeof BetaAdminDeleteResponse>;
