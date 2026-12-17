import type { EntitlementsResponse } from "@flump/api-contract";

/** Settings route action intent for the admin-only manual Flump Plus toggle. */
export const ADMIN_PLUS_INTENT = "admin-plus" as const;

export type AdminPlusActionData =
  | { intent: typeof ADMIN_PLUS_INTENT; ok: true; entitlements: EntitlementsResponse }
  | { intent: typeof ADMIN_PLUS_INTENT; ok: false };
