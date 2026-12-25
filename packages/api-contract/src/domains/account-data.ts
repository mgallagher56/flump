import { z } from "zod";

/**
 * The phrase the person types to confirm account deletion (BE-04). The backend requires it in
 * the request body too, so the confirmation is not only a browser check.
 */
// the word the person types to confirm deletion, not a credential
// nosemgrep: ajinabraham.njsscan.generic.hardcoded_secrets.node_username
export const DELETE_USER_CONFIRMATION = "DELETE";

/** DELETE /user-profile request body. */
export const DeleteUserRequest = z.strictObject({
  confirmation: z.literal(DELETE_USER_CONFIRMATION),
});
export type DeleteUserRequest = z.infer<typeof DeleteUserRequest>;

/**
 * DELETE /user-profile. `deleted`: every stored row and the login are gone. `identity_pending`:
 * every stored row is gone, but removing the login failed; repeating the same request is safe and
 * finishes the job.
 */
export const DeleteUserResponse = z.strictObject({
  status: z.enum(["deleted", "identity_pending"]),
});
export type DeleteUserResponse = z.infer<typeof DeleteUserResponse>;

/**
 * GET /user-profile/export/summary: whether the caller has anything to export beyond the bare
 * account record (the terms screen offers "Download your data" only then).
 * A bare boolean: no counts and no section names.
 */
export const AccountExportSummaryResponse = z.strictObject({
  hasData: z.boolean(),
});
export type AccountExportSummaryResponse = z.infer<typeof AccountExportSummaryResponse>;
