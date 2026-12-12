import { z } from "zod";

/**
 * Rollout flags (plan "Flump feature flags and gradual rollout", owner choice 12 Dec 2026: a
 * home-built table in Postgres). Each key is one area of Flump that can be switched on in stages
 * after human and tester review. The backend decides, once per person, which areas are on and
 * answers `GET /features`; the web and phone apps only show what that list holds, and the backend
 * refuses an area's own routes while it is off for the caller.
 *
 * Not to be confused with Flump Plus entitlements (`docs/launch/entitlements-design.md`): a rollout
 * flag says whether an area is ready for this person yet and is deleted once the area is on for
 * everyone; an entitlement says whether the person has paid for it.
 */
export const FEATURE_KEYS = [
  "pay",
  "budget",
  "checkIn",
  "calculators",
  "savings",
  "savingsGoals",
  "accountsList",
  "netWorthHistory",
  "debt",
  "mortgage",
  "mortgageEstimates",
  "pension",
  "retirement",
  "selfAssessment",
  "workLog",
  "imports",
  "bankSync",
  "connectAi",
  "household",
] as const;

export const FeatureKey = z.enum(FEATURE_KEYS);
export type FeatureKey = z.infer<typeof FeatureKey>;

/**
 * Where an area is in its rollout. `off`: nobody. `testers`: the admins (`BETA_ADMIN_USER_IDS`)
 * only. `on`: everyone the beta lets in.
 */
export const FEATURE_STATES = ["off", "testers", "on"] as const;
export const FeatureState = z.enum(FEATURE_STATES);
export type FeatureState = z.infer<typeof FeatureState>;

export function isFeatureKey(value: unknown): value is FeatureKey {
  return typeof value === "string" && (FEATURE_KEYS as ReadonlyArray<string>).includes(value);
}

/** GET /features: the areas switched on for the caller, in `FEATURE_KEYS` order. */
export const FeatureListResponse = z.strictObject({
  features: z.array(FeatureKey),
});
export type FeatureListResponse = z.infer<typeof FeatureListResponse>;
