/**
 * The choices Settings and onboarding offer for profile facts, shared by their forms and by the
 * change review (which names a staged value as the forms do). Plain data, so the review page does
 * not load the forms' components.
 */

/** The housing, pay and tax choices live in @flump/copy, where the phone reads them too. */
export {
  EMPLOYMENT_TYPE_OPTIONS,
  HOUSING_OPTIONS as HOUSING_STATUS_OPTIONS,
  PAY_BASIS_OPTIONS as PAY_BASIS_ITEMS,
  PAY_ENTRY_OPTIONS,
  PAY_FREQUENCY_OPTIONS,
  STUDENT_LOAN_OPTIONS,
  TAX_REGION_OPTIONS,
} from "@flump/copy/pay";
