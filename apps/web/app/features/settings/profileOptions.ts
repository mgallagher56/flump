/**
 * The choices Settings and onboarding offer for profile facts, shared by their forms and by the
 * change review (which names a staged value as the forms do). Plain data, so the review page does
 * not load the forms' components.
 */

/** Where the person lives: onboarding's housing step, four answers in a fixed order. */
export const HOUSING_STATUS_OPTIONS = [
  { value: "renting", label: "Renting" },
  { value: "mortgage", label: "Paying a mortgage" },
  { value: "own_outright", label: "Own with no mortgage" },
  { value: "living_with_family", label: "Living with family or friends" },
] as const;

/** The pay and tax choices live in @flump/copy, where the phone reads them too. */
export {
  EMPLOYMENT_TYPE_OPTIONS,
  PAY_BASIS_OPTIONS as PAY_BASIS_ITEMS,
  PAY_FREQUENCY_OPTIONS,
  STUDENT_LOAN_OPTIONS,
  TAX_REGION_OPTIONS,
} from "@flump/copy/pay";
