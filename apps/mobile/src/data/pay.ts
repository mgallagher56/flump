/**
 * The profile facts the Pay tab is worked out from (E12 S13, plan 9.10d): the salary and the
 * answers `selectTakeHome` reads, each optional, other fields ignored, picked loosely from the
 * contract as `StripProfile` is. Parsed from the one cached `GET /user-profile` answer, so the tab
 * sends no request of its own; kept apart from the other picks, so a value only these facts hold
 * (a region a newer backend adds) puts only the Pay tab out of step. Saves go through
 * `useSaveProfile` (`PATCH /user-profile` with `If-Match`).
 */
import { UserProfileResponse } from "@flump/api-contract";

const PayProfile = UserProfileResponse.pick({
  annualSalary: true,
  payFrequency: true,
  paidTwiceAMonth: true,
  payBasis: true,
  hourlyRate: true,
  usualHoursAWeek: true,
  loggedHoursAWeek: true,
  payDayAmount: true,
  employmentType: true,
  taxRegion: true,
  studentLoanPlans: true,
  pensionPercent: true,
  isSalarySacrifice: true,
  isSalarySacrificeEmployerNi: true,
  monthlyTakeHome: true,
  // The Child Benefit section's saved number: no pay figure reads it.
  childBenefitChildren: true,
  // The Self Assessment page's tax pot account: no pay figure reads it.
  taxPotAccountId: true,
  taxPotPaymentsOnAccount: true,
  // Outside the UK take-home pay is typed, never worked out.
  country: true,
  onboardingCompleted: true,
  // The room "Your pay over time" keeps while it loads: no pay figure reads it.
  hasPayLine: true,
  updatedAt: true,
})
  .partial()
  .loose();
export type PayProfile = ReturnType<typeof PayProfile.parse>;

/** What the Child Benefit section saves: a change to it marks that section, not the pay figures. */
export const CHILD_BENEFIT_FIELDS: ReadonlyArray<string> = ["childBenefitChildren"];

/** What the tax pot on Self Assessment saves: a change to it marks that card, not the pay figures. */
export const TAX_POT_FIELDS: ReadonlyArray<string> = ["taxPotAccountId", "taxPotPaymentsOnAccount"];

/** The profile fields the Pay tab is worked out from: a change to one marks it "Not sent yet". */
export const PAY_PROFILE_FIELDS: ReadonlyArray<string> = Object.keys(PayProfile.shape).filter(
  (field) => !CHILD_BENEFIT_FIELDS.includes(field) && !TAX_POT_FIELDS.includes(field),
);

/** The Pay tab's facts from the cached profile answer, or null when they do not parse. */
export function parsePayProfile(profile: unknown): PayProfile | null {
  const parsed = PayProfile.safeParse(profile ?? {});
  return parsed.success ? parsed.data : null;
}
