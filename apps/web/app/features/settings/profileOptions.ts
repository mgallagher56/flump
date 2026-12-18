/**
 * The choices Settings and onboarding offer for profile facts, shared by their forms and by the
 * change review (which names a staged value as the forms do). Plain data, so the review page does
 * not load the forms' components.
 */

export const TAX_REGION_OPTIONS = [
  { value: "", label: "Not set (England, Wales and Northern Ireland rates assumed)" },
  { value: "ENGLAND", label: "England" },
  { value: "WALES", label: "Wales" },
  { value: "SCOTLAND", label: "Scotland" },
  { value: "NORTHERN_IRELAND", label: "Northern Ireland" },
] as const;

export const STUDENT_LOAN_OPTIONS = [
  { value: "NONE", label: "None" },
  { value: "PLAN_1", label: "Plan 1" },
  { value: "PLAN_2", label: "Plan 2" },
  { value: "PLAN_4", label: "Plan 4 (Scotland)" },
  { value: "PLAN_5", label: "Plan 5" },
  { value: "POSTGRAD", label: "Postgraduate loan" },
] as const;

export const EMPLOYMENT_TYPE_OPTIONS = [
  { value: "", label: "Not set" },
  { value: "employed", label: "Employed" },
  { value: "self-employed", label: "Self-employed" },
  { value: "other", label: "Other" },
] as const;

/** Where the person lives: onboarding's housing step, four answers in a fixed order. */
export const HOUSING_STATUS_OPTIONS = [
  { value: "renting", label: "Renting" },
  { value: "mortgage", label: "Paying a mortgage" },
  { value: "own_outright", label: "Own with no mortgage" },
  { value: "living_with_family", label: "Living with family or friends" },
] as const;

/** How often pay arrives (finance-engine PAY_FREQUENCIES). */
export const PAY_FREQUENCY_OPTIONS = [
  { value: "monthly", label: "Every month" },
  { value: "four-weekly", label: "Every 4 weeks" },
  { value: "fortnightly", label: "Every 2 weeks" },
  { value: "weekly", label: "Every week" },
] as const;

/** One pay day's figure, after the amount: "£520 a week". Monthly pages already say "a month". */
export const PER_PAY_DAY = {
  monthly: "a month",
  "four-weekly": "every 4 weeks",
  fortnightly: "every 2 weeks",
  weekly: "a week",
} as const;

/** How pay is set (finance-engine PAY_BASES). */
export const PAY_BASIS_ITEMS = [
  { value: "salary", label: "Yearly salary" },
  { value: "hourly", label: "Hourly rate" },
] as const;
