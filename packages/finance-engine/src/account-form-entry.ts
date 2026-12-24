/**
 * The add and edit account form on its own (`@flump/finance-engine/account-form`), for the mobile
 * app (E12 S8). Metro does not drop unused exports, so importing the package root bundles all of
 * it, including the tax vector catalogue. This entry reaches only what the account forms need;
 * `account-form-entry.test.ts` keeps the vectors out of it.
 */

export { isOwedAccountType } from "./account-balance.js";
export {
  ACCOUNT_FORM_SECTION_HEADINGS,
  ACCOUNT_FORM_TYPES,
  type AccountFormSection,
  type AccountFormSectionId,
  accountFormSections,
  ACCOUNT_SUBTYPE_LABEL,
  type AccountFieldSet,
  type AccountFormFields,
  type AccountFormPrefill,
  type AccountFormState,
  type AccountRequest,
  accountBalanceShown,
  accountBalanceStored,
  accountFieldSet,
  accountFieldsFromValues,
  accountFormFromSaved,
  accountFormIsChildMoney,
  accountFormNeedsPlan,
  accountFormToSend,
  accountFormTypeOptions,
  accountFormValues,
  accountKindOptions,
  accountRequestFrom,
  changedFields,
  heldBeforeKind,
  type HeldBeforeKind,
  INVESTMENT_SUBTYPE_OPTIONS,
  LOAN_SUBTYPE_OPTIONS,
  MORTGAGE_REPAYMENT_OPTIONS,
  MORTGAGE_SUBTYPE_OPTIONS,
  type MortgageLike,
  type MortgageLinkChoices,
  mortgageLinkChoices,
  newAccountForm,
  OWNERSHIP_OPTIONS,
  PROPERTY_SUBTYPE_OPTIONS,
  POT_STATUS_OPTIONS,
  type PotStatusOption,
  type PropertyPrefill,
  propertyPrefillFor,
  resolveSharePercent,
  SAVINGS_SUBTYPE_OPTIONS,
  type SavedAccountForForm,
  STUDENT_LOAN_PLAN_OPTIONS,
  withAccountType,
  withPotStatus,
} from "./account-form.js";
export { typeChangeFlipsSign } from "./account-type-change.js";
export { isBuyToLetAccount } from "./buy-to-let.js";
export {
  type AccountOwnership,
  canAccountBeJoint,
  DEFAULT_JOINT_SHARE_PERCENT,
  describeJointLiabilityNotice,
  describeJointWholeValue,
} from "./joint-share.js";
export * from "./account-form-save.js";
export * from "./home-form-save.js";
export * from "./home-form.js";
export type { AddKey, SaveAnswer, SaveRefusal, SettledSave } from "./settled-save.js";
