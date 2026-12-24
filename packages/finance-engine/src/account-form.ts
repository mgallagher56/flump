/**
 * The add and edit account form, shared by web's Accounts dialog and the mobile app (E12 S8): the
 * types and their fields, the kinds, the form's state and the values it posts, the changed-fields
 * rule for an edit, the sign rule for a debt, the share rule and the body a route reads back.
 * Moved from `apps/web` with no change to what is sent (`accountFormSave.characterisation.test`).
 */

import { formatCurrency } from "@flump/format";
import { isOwedAccountType } from "./account-balance.js";
import { categorizeAccountType, takesChildMoney } from "./account-category.js";
import { isOverdrawableAccountType } from "./account-type-change.js";
import { BUY_TO_LET_PROPERTY_LABEL, isBuyToLetAccount } from "./buy-to-let.js";
import { INVESTMENT_RISK_NOTICE } from "./disclaimers.js";
import {
  canAccountBeJoint,
  DEFAULT_JOINT_SHARE_PERCENT,
  JUNIOR_ISA_SUBTYPE,
} from "./joint-share.js";
import type { AccountOwnership } from "./joint-share.js";
import { HOME_ESTIMATE_LABEL } from "./picture/selectors/portfolio-totals.js";

// ---------------------------------------------------------------------------------------------
// Types and options
// ---------------------------------------------------------------------------------------------

/**
 * The account types the add form offers, in the order the type select lists them. An overdraft is
 * not a type of its own: it is set on its current account (owner, 10 December 2026). "Property"
 * is the one "Home or property" entry, which opens the combined home form (`home-form.ts`) and
 * adds the mortgage too when there is one, so "Mortgage" is not listed for an add (owner, 10
 * December 2026: "Two rows, one form").
 */
export const ACCOUNT_FORM_TYPES = [
  "Current",
  "Saving",
  "Investment",
  "Pension",
  "Property",
  "Credit Card",
  "Loan",
  "Student Loan",
  "Owed",
] as const;

/** Account types and kinds that exist only under UK rules (`usesUkRules`). */
const UK_ONLY_ACCOUNT_TYPES: ReadonlySet<string> = new Set(["Student Loan"]);
const UK_ONLY_ACCOUNT_KINDS: ReadonlySet<string> = new Set([
  "cash_isa",
  "lifetime_isa",
  "stocks_and_shares_isa",
  JUNIOR_ISA_SUBTYPE,
]);

/** For a form shown to a person whose country may not use UK rules. Defaults to the UK. */
export interface UkRulesOption {
  ukRules?: boolean;
}

/** Whether a form offers a type: outside the UK, a UK-only one only while the account is saved as it. */
const offersType = (type: string, ukRules: boolean, savedType?: string | null): boolean =>
  ukRules || type === savedType || !UK_ONLY_ACCOUNT_TYPES.has(type);

/**
 * The kinds (subtypes) a form offers, by the same rule: outside the UK no ISA, except the one the
 * account is saved as, so an ISA kept after a move is not re-kinded by an edit.
 */
export function accountKindOptions<T extends { readonly value: string }>(
  options: ReadonlyArray<T>,
  savedKind?: string | null,
  { ukRules = true }: UkRulesOption = {},
): ReadonlyArray<T> {
  return ukRules
    ? options
    : options.filter((o) => o.value === savedKind || !UK_ONLY_ACCOUNT_KINDS.has(o.value));
}

/**
 * The type select's options for a form: the add form's types. An edit (a saved type given) also
 * lists Mortgage before Loan, so another debt can still become one. Outside the UK the UK-only
 * types are left out, unless the account is already saved as one. So is Mortgage while that area
 * is off for the person (`mortgageOpen`), as the backend refuses one.
 */
export function accountFormTypeOptions(
  savedType?: string | null,
  { ukRules = true, mortgageOpen = true }: UkRulesOption & { mortgageOpen?: boolean } = {},
): ReadonlyArray<string> {
  const types: Array<string> = ACCOUNT_FORM_TYPES.filter((type) =>
    offersType(type, ukRules, savedType),
  );
  if (!savedType || (!mortgageOpen && savedType !== "Mortgage")) {
    return types;
  }
  types.splice(types.indexOf("Loan"), 0, "Mortgage");
  return types;
}

export const SAVINGS_SUBTYPE_OPTIONS = [
  { value: "easy_access", label: "Easy access savings" },
  { value: "notice", label: "Notice savings" },
  { value: "regular_saver", label: "Regular saver" },
  { value: "fixed_term", label: "Fixed term savings" },
  { value: "general_savings", label: "General savings" },
  { value: "cash_isa", label: "Cash ISA" },
  { value: "lifetime_isa", label: "Lifetime ISA (LISA)" },
  { value: JUNIOR_ISA_SUBTYPE, label: "Junior ISA" },
] as const;

export const INVESTMENT_SUBTYPE_OPTIONS = [
  { value: "stocks_and_shares_isa", label: "Stocks and shares ISA" },
  { value: "general_investment", label: "General investment account" },
  { value: JUNIOR_ISA_SUBTYPE, label: "Junior ISA" },
] as const;

export const MORTGAGE_SUBTYPE_OPTIONS = [
  { value: "residential_mortgage", label: "Residential mortgage" },
  { value: "btl_mortgage", label: "Buy-to-let (BTL) mortgage" },
] as const;

/** Property kinds (system audit slice 4, L71): the home, or a property let out. */
export const PROPERTY_SUBTYPE_OPTIONS = [
  { value: "home", label: "Home" },
  { value: "rental", label: "Rental property" },
] as const;

/** Loan kinds (system audit slice 4): labels only, no figure reads them. */
export const LOAN_SUBTYPE_OPTIONS = [
  { value: "car_finance", label: "Car finance or HP" },
  { value: "buy_now_pay_later", label: "Buy now, pay later" },
  { value: "other_loan", label: "Personal or other loan" },
] as const;

/** How a mortgage is repaid, stored on the Mortgage account. */
export const MORTGAGE_REPAYMENT_OPTIONS = [
  { value: "repayment", label: "Repayment" },
  { value: "interest-only", label: "Interest only" },
] as const;

/** Student loan repayment plans (stored values, matches the backend allow-list). */
export const STUDENT_LOAN_PLAN_OPTIONS = [
  { value: "PLAN_1", label: "Plan 1" },
  { value: "PLAN_2", label: "Plan 2" },
  { value: "PLAN_4", label: "Plan 4 (Scotland)" },
  { value: "PLAN_5", label: "Plan 5" },
  { value: "POSTGRAD", label: "Postgraduate" },
] as const;

export const OWNERSHIP_OPTIONS = [
  { value: "sole", label: "Sole (yours only)" },
  { value: "joint", label: "Joint" },
] as const;

/** The label of each stored kind, for lists and pages that show it. */
export const ACCOUNT_SUBTYPE_LABEL: Record<string, string> = Object.fromEntries(
  [
    ...SAVINGS_SUBTYPE_OPTIONS,
    ...INVESTMENT_SUBTYPE_OPTIONS,
    ...MORTGAGE_SUBTYPE_OPTIONS,
    ...PROPERTY_SUBTYPE_OPTIONS,
    ...LOAN_SUBTYPE_OPTIONS,
  ].map((o) => [o.value, o.label]),
);

// ---------------------------------------------------------------------------------------------
// The field set
// ---------------------------------------------------------------------------------------------

interface FieldOption {
  readonly value: string;
  readonly label: string;
}

/**
 * The fields an account of one type shows, defined once for every form that adds or edits an
 * account: the Accounts dialog and the Savings, Debt and Pension dialogs (system audit slice 4,
 * SD-8). A page dialog may offer fewer types, but for a given type it shows these fields.
 */
export interface AccountFieldSet {
  /** The kind select (the account subtype), or null when the type has no kinds. */
  kind: { label: string; options: ReadonlyArray<FieldOption> } | null;
  /** The interest rate or growth field, with the label for this type, or null. */
  interestRate: { label: string; hint?: string } | null;
  /** The monthly amount (saved, paid in or paid off), with the label for this type, or null. */
  monthlyContribution: { label: string; hint?: string } | null;
  /** Credit limit and the 0% interest end date (Credit Card). */
  creditFields: boolean;
  /**
   * A current account's arranged overdraft (Current): the limit, stored as `creditLimit`, and the
   * overdraft's interest rate, stored as `interestRate`. Both optional. Null for every other type.
   */
  overdraft: {
    limit: { label: string; hint: string };
    rate: { label: string };
  } | null;
  /** A line under the balance field (Current: it can be below zero), or null. */
  balanceHint: string | null;
  /** Term, fixed-rate end, repayment type and the linked property (Mortgage). */
  mortgageFields: boolean;
  /** The student loan repayment plan (Student Loan). */
  studentLoanPlan: boolean;
  /**
   * Whether the pot is still paid into (Pension), web's "Pot status": a past pot takes no regular
   * payment, so its monthly amount is not kept. Null for every other type.
   */
  potStatus: {
    legend: string;
    options: ReadonlyArray<FieldOption & { readonly description: string }>;
  } | null;
  /** Ownership and share, where the engine allows a joint account (never an ISA or a pension). */
  joint: boolean;
  /**
   * The "This is a child's money" switch (Saving and Investment), or null. A Junior ISA is always a
   * child's, so its switch is on and cannot be turned off (`fixedOn`).
   */
  childMoney: { fixedOn: boolean } | null;
}

/** A pension pot's status, in web's Pension dialog words (E12 S12 ruling 2). */
export const POT_STATUS_OPTIONS = [
  { value: "current", label: "Current pot", description: "Active workplace or personal pension" },
  { value: "past", label: "Past pot", description: "Previous employer or frozen pot" },
] as const;

const DEBT_RATE = { label: "Interest rate (APR) (optional)" };
const DEBT_MONTHLY = { label: "Minimum payment each month (optional)" };

/** A current account's arranged overdraft, in the form's words (owner, 10 December 2026). */
export const CURRENT_ACCOUNT_OVERDRAFT = {
  limit: {
    label: "Arranged overdraft limit (optional)",
    hint: "The limit your bank agreed, even if you are not overdrawn now.",
  },
  rate: { label: "Overdraft interest rate (EAR) (optional)" },
} as const;

/** Under a current account's balance: an overdrawn account is entered as a figure below zero. */
export const CURRENT_ACCOUNT_BALANCE_HINT = "This can be below zero if the account is overdrawn.";

function base(
  fields: Partial<Omit<AccountFieldSet, "joint" | "childMoney">> = {},
): Omit<AccountFieldSet, "joint" | "childMoney"> {
  return {
    kind: null,
    interestRate: null,
    monthlyContribution: null,
    creditFields: false,
    mortgageFields: false,
    studentLoanPlan: false,
    potStatus: null,
    overdraft: null,
    balanceHint: null,
    ...fields,
  };
}

const BY_TYPE: Record<string, Omit<AccountFieldSet, "joint" | "childMoney">> = {
  Current: base({
    overdraft: CURRENT_ACCOUNT_OVERDRAFT,
    balanceHint: CURRENT_ACCOUNT_BALANCE_HINT,
  }),
  Saving: base({
    kind: { label: "Kind of account (optional)", options: SAVINGS_SUBTYPE_OPTIONS },
    interestRate: { label: "Interest rate (AER)" },
    monthlyContribution: { label: "Saved each month" },
  }),
  Investment: base({
    kind: { label: "Kind of account (optional)", options: INVESTMENT_SUBTYPE_OPTIONS },
    interestRate: { label: "Estimated annual return (%)", hint: INVESTMENT_RISK_NOTICE },
    monthlyContribution: { label: "Saved each month" },
  }),
  Pension: base({
    interestRate: { label: "Assumed growth a year (optional)" },
    monthlyContribution: {
      label: "Extra paid in each month (optional)",
      // A getter, so the currency is read when the form is drawn.
      get hint() {
        return `Enter the full amount going in each month and include any top-up from the provider. If you pay ${formatCurrency(80)} and the provider adds ${formatCurrency(20)}, enter ${formatCurrency(100)}.`;
      },
    },
    potStatus: { legend: "Pot status", options: POT_STATUS_OPTIONS },
  }),
  Property: base({
    kind: { label: "Home or rental", options: PROPERTY_SUBTYPE_OPTIONS },
  }),
  "Credit Card": base({
    interestRate: DEBT_RATE,
    monthlyContribution: DEBT_MONTHLY,
    creditFields: true,
  }),
  Loan: base({
    kind: { label: "Kind of loan (optional)", options: LOAN_SUBTYPE_OPTIONS },
    interestRate: DEBT_RATE,
    monthlyContribution: DEBT_MONTHLY,
  }),
  Mortgage: base({
    kind: { label: "Kind of mortgage (optional)", options: MORTGAGE_SUBTYPE_OPTIONS },
    interestRate: { label: "Interest rate (optional)" },
    monthlyContribution: { label: "Monthly payment (optional)" },
    mortgageFields: true,
  }),
  "Student Loan": base({ studentLoanPlan: true }),
  Owed: base(),
};

/** The fields for an account of this type (and name and kind, which decide whether it can be joint). */
export function accountFieldSet(account: {
  type?: string | null;
  name?: string | null;
  accountSubtype?: string | null;
}): AccountFieldSet {
  const fields = BY_TYPE[account.type ?? ""] ?? base();
  return {
    ...fields,
    joint: canAccountBeJoint({
      name: account.name ?? "",
      type: account.type ?? undefined,
      accountSubtype: account.accountSubtype || null,
    }),
    childMoney: takesChildMoney(categorizeAccountType(account.type))
      ? { fixedOn: account.accountSubtype === JUNIOR_ISA_SUBTYPE }
      : null,
  };
}

/** Whether the form's account is a child's money: its switch is on, or it is a Junior ISA. */
export function accountFormIsChildMoney(
  state: Pick<AccountFormState, "type" | "accountSubtype" | "childMoney">,
): boolean {
  const { childMoney } = accountFieldSet(state);
  return childMoney !== null && (childMoney.fixedOn || state.childMoney);
}

/** What the "already had it" switch is about: money held, a debt, a home or money owed to them. */
export type HeldBeforeKind = "money" | "debt" | "home" | "owedToYou";

/** The words the form's "already had it" switch takes for an account of this type. */
export function heldBeforeKind(type: string | null | undefined): HeldBeforeKind {
  if (isOwedAccountType(type)) {
    return "debt";
  }
  return type === "Property" ? "home" : type === "Owed" ? "owedToYou" : "money";
}

// ---------------------------------------------------------------------------------------------
// The form's sections
// ---------------------------------------------------------------------------------------------

/**
 * The titled groups the form's fields sit in, in order (owner, 10 December 2026), the same on web
 * and mobile:
 * - `about`: name, account type, kind, student loan plan and the note on a type change.
 * - `amount`: the balance (or amount owed), interest rate, pot status, monthly amount, credit
 *   limit and the 0% period's end.
 * - `overdraft`: a current account's arranged overdraft limit and its interest rate.
 * - `ownership`: ownership and share and their notes.
 * - `mortgageTerm`: how it is repaid, years and months left and the fixed rate's end.
 * - `property`: the property select or the home value field, and the equity line.
 */
export type AccountFormSectionId =
  | "about"
  | "amount"
  | "overdraft"
  | "ownership"
  | "mortgageTerm"
  | "property";

export interface AccountFormSection {
  id: AccountFormSectionId;
  /** Read as the group's heading (a fieldset's legend on web, a header on mobile). */
  heading: string;
}

export const ACCOUNT_FORM_SECTION_HEADINGS = {
  about: "About the account",
  amountWorth: "What it is worth",
  /** A current account holds money, it is not worth something (owner, 22 December 2026). */
  amountBalance: "Balance",
  amountOwed: "What you owe",
  amountOwedToYou: "What you are owed",
  overdraft: "Overdraft",
  ownership: "Who it belongs to",
  mortgageTerm: "Mortgage term",
  property: "The property",
} as const;

/**
 * The sections the form shows for an account of this type, in order. The first two always show
 * (name, type and balance always do). The overdraft shows for a current account. Ownership shows only when the form shows its fields or its
 * note, which each app decides (partner mode, a saved joint account); the mortgage's two only for a
 * mortgage, and its property only when the form asks which property or what it is worth. A
 * section with nothing in it is never listed.
 */
export function accountFormSections(input: {
  type: string | null | undefined;
  showsOwnership: boolean;
  showsProperty: boolean;
}): Array<AccountFormSection> {
  const fields = BY_TYPE[String(input.type)];
  const mortgageFields = fields?.mortgageFields === true;
  const h = ACCOUNT_FORM_SECTION_HEADINGS;
  const sections: Array<AccountFormSection> = [
    { id: "about", heading: h.about },
    {
      id: "amount",
      heading: isOwedAccountType(input.type)
        ? h.amountOwed
        : input.type === "Owed"
          ? h.amountOwedToYou
          : input.type === "Current"
            ? h.amountBalance
            : h.amountWorth,
    },
  ];
  if (fields?.overdraft) {
    sections.push({ id: "overdraft", heading: h.overdraft });
  }
  if (input.showsOwnership) {
    sections.push({ id: "ownership", heading: h.ownership });
  }
  if (mortgageFields) {
    sections.push({ id: "mortgageTerm", heading: h.mortgageTerm });
    if (input.showsProperty) {
      sections.push({ id: "property", heading: h.property });
    }
  }
  return sections;
}

const sameValue = (a: string, b: string): boolean => {
  if (a === b) {
    return true;
  }
  if (a === "" || b === "") {
    return false;
  }
  const x = Number(a);
  const y = Number(b);
  return Number.isFinite(x) && Number.isFinite(y) && x === y;
};

/**
 * The values an edit sends: only those that differ from what the form opened with. Values are
 * compared as typed strings, so "" and "" are the same and an untouched field is never sent.
 * Two figures are the same when both are numbers of equal value ("1200" and "1200.00").
 */
export function changedFields<K extends string>(
  opened: Readonly<Record<K, string>>,
  current: Readonly<Record<K, string>>,
): Partial<Record<K, string>> {
  const changed: Partial<Record<K, string>> = {};
  for (const key of Object.keys(current) as Array<K>) {
    if (!sameValue(opened[key] ?? "", current[key] ?? "")) {
      changed[key] = current[key];
    }
  }
  return changed;
}

// ---------------------------------------------------------------------------------------------
// The sign rule and the share rule
// ---------------------------------------------------------------------------------------------

/**
 * Liabilities are stored as minus the amount owed, but the form shows the positive amount owed,
 * as the rest of the app does. The balance the form shows for a stored one.
 */
export function accountBalanceShown(
  type: string | null | undefined,
  stored: number | null | undefined,
): string {
  if (stored === undefined || stored === null) {
    return "";
  }
  return String(isOwedAccountType(type) ? Math.abs(stored) : stored);
}

/** The figure to send: a liability goes back as minus the amount owed, which is what is stored. */
export function accountBalanceStored(type: string | null | undefined, shown: string): string {
  if (shown === "" || !isOwedAccountType(type)) {
    return shown;
  }
  const owed = Math.abs(Number(shown));
  return owed === 0 ? "0" : String(-owed);
}

/** The share to save: 1 to 99, whole, for a joint account; null for a sole one. */
export function resolveSharePercent(
  ownership: AccountOwnership,
  sharePercent: number | null,
): number | null {
  return ownership === "joint"
    ? Math.min(99, Math.max(1, Math.round(sharePercent ?? DEFAULT_JOINT_SHARE_PERCENT)))
    : null;
}

// ---------------------------------------------------------------------------------------------
// The form's state and the values it posts
// ---------------------------------------------------------------------------------------------

/** Every field the form holds, as typed. The balance is the shown figure (owed, for a debt). */
export interface AccountFormState {
  name: string;
  type: string;
  accountSubtype: string;
  balance: string;
  interestRate: string;
  monthlyContribution: string;
  studentLoanPlan: string;
  creditLimit: string;
  promoZeroPercentUntil: string;
  termYears: string;
  termExtraMonths: string;
  fixedRateEndDate: string;
  repaymentType: string;
  linkedAccountId: string;
  ownership: AccountOwnership;
  sharePercent: number | null;
  /**
   * A pension pot still paid into; only a saved `false` marks a past pot. Null on a form that does
   * not show the pot status (web's generic account dialog), which then keeps and posts the monthly
   * amount as before and posts no status.
   */
  isCurrent: boolean | null;
  /** The switch as set. A Junior ISA counts as on whatever it holds (`accountFormIsChildMoney`). */
  childMoney: boolean;
  /**
   * They already had it (or owed it) before they added it, so adding it is no change in net worth.
   * On for a new account; off says the money, or the debt, is new.
   */
  heldBefore: boolean;
}

/** A saved account, as stored, that the edit form opens with. */
export interface SavedAccountForForm {
  id?: string;
  name?: string;
  type?: string;
  accountSubtype?: string | null;
  balance?: number;
  interestRate?: number | null;
  monthlyContribution?: number | null;
  creditLimit?: number | null;
  promoZeroPercentUntil?: string | null;
  studentLoanPlan?: string | null;
  termMonths?: number | null;
  fixedRateEndDate?: string | null;
  repaymentType?: string | null;
  linkedAccountId?: string | null;
  ownership?: AccountOwnership | string | null;
  sharePercent?: number | null;
  /** Pension only: false for a past pot. */
  isCurrent?: boolean | null;
  /** Saving and Investment only: the person marked it as a child's money. */
  childMoney?: boolean | null;
  /** They already had it before they added it (`RawAccount.heldBefore`). */
  heldBefore?: boolean | null;
  /** The saved account's version, sent with an edit so a change made elsewhere is not overwritten. */
  updatedAt?: string;
}

/** What the add form may open with (for example "Add an estimate": a Property called "Home"). */
export interface AccountFormPrefill {
  initialName?: string;
  initialType?: string;
  initialSubtype?: string;
  initialOwnership?: AccountOwnership;
  initialSharePercent?: number | null;
}

const numberText = (value: number | null | undefined): string =>
  value === undefined || value === null || !Number.isFinite(Number(value)) ? "" : String(value);

const termParts = (months: number | null | undefined): [string, string] => {
  if (months === undefined || months === null || !Number.isFinite(Number(months))) {
    return ["", ""];
  }
  const whole = Math.round(Number(months));
  return [String(Math.floor(whole / 12)), String(whole % 12)];
};

/** For a form that shows the pension's "Pot status" (web's Pension dialog, mobile's form). */
export interface PotStatusOption {
  potStatus?: boolean;
}

/** The edit form's state for a saved account. */
export function accountFormFromSaved(
  account: SavedAccountForForm,
  { potStatus = false }: PotStatusOption = {},
): AccountFormState {
  const [termYears, termExtraMonths] = termParts(account.termMonths);
  return {
    name: account.name || "",
    type: account.type || ACCOUNT_FORM_TYPES[0],
    accountSubtype: account.accountSubtype || "",
    balance: accountBalanceShown(account.type, account.balance),
    interestRate: numberText(account.interestRate),
    monthlyContribution: numberText(account.monthlyContribution),
    studentLoanPlan: account.studentLoanPlan || "",
    creditLimit: numberText(account.creditLimit),
    promoZeroPercentUntil: account.promoZeroPercentUntil || "",
    termYears,
    termExtraMonths,
    fixedRateEndDate: account.fixedRateEndDate || "",
    repaymentType: account.repaymentType || "",
    linkedAccountId: account.linkedAccountId || "",
    ownership: account.ownership === "joint" ? "joint" : "sole",
    sharePercent: account.sharePercent ?? DEFAULT_JOINT_SHARE_PERCENT,
    isCurrent: potStatus ? account.isCurrent !== false : null,
    childMoney: account.childMoney === true,
    heldBefore: account.heldBefore === true,
  };
}

/** The add form's state: empty, or what the prefill gives. */
export function newAccountForm(
  prefill: AccountFormPrefill = {},
  { potStatus = false }: PotStatusOption = {},
): AccountFormState {
  return {
    name: prefill.initialName ?? "",
    type: prefill.initialType ?? ACCOUNT_FORM_TYPES[0],
    accountSubtype: prefill.initialSubtype ?? "",
    balance: "",
    interestRate: "",
    monthlyContribution: "",
    studentLoanPlan: "",
    creditLimit: "",
    promoZeroPercentUntil: "",
    termYears: "",
    termExtraMonths: "",
    fixedRateEndDate: "",
    repaymentType: "",
    linkedAccountId: "",
    ownership: prefill.initialOwnership === "joint" ? "joint" : "sole",
    sharePercent: prefill.initialSharePercent ?? DEFAULT_JOINT_SHARE_PERCENT,
    isCurrent: potStatus ? true : null,
    childMoney: false,
    heldBefore: true,
  };
}

/**
 * Sets the pot status, as web's Pension dialog: a change of status clears the monthly amount, so a
 * past pot switched to current starts with none, never the old stored amount.
 */
export function withPotStatus(state: AccountFormState, isCurrent: boolean): AccountFormState {
  return state.isCurrent === isCurrent ? state : { ...state, isCurrent, monthlyContribution: "" };
}

/**
 * The shown balance for the new type, by the stored sign rule. A debt shows the amount owed (stored
 * negative). Moving to Current, which keeps its sign and can be overdrawn, the debt stays owed, so
 * 500 owed shows -500 (CH-4 keeps the stored sign). Moving from any non-debt to a debt, the figure
 * shows as owed (its size). A debt moving to a type that cannot be overdrawn re-signs positive
 * (CH-4, typeChangeFlipsSign), so its shown amount is unchanged, as is any other move.
 */
const balanceForType = (balance: string, from: string, to: string): string => {
  const value = Number(balance);
  if (balance.trim() === "" || !Number.isFinite(value) || value === 0) {
    return balance;
  }
  const fromOwed = isOwedAccountType(from);
  const toOwed = isOwedAccountType(to);
  if (fromOwed && !toOwed && isOverdrawableAccountType(to)) {
    return String(-Math.abs(value));
  }
  if (!fromOwed && toOwed) {
    return String(Math.abs(value));
  }
  return balance;
};

/**
 * Changes the form's type. The kind always clears. A rate typed for a current account is its
 * overdraft's, so it clears when the type changes to or from Current: it never becomes a savings
 * AER or a card's APR unseen. The shown balance follows the stored sign rule for the new type (balanceForType).
 */
export function withAccountType(state: AccountFormState, type: string): AccountFormState {
  if (state.type === type) {
    return { ...state, accountSubtype: "" };
  }
  const rateChangesMeaning = state.type === "Current" || type === "Current";
  return {
    ...state,
    type,
    accountSubtype: "",
    balance: balanceForType(state.balance, state.type, type),
    ...(rateChangesMeaning && { interestRate: "" }),
  };
}

/** Whole months from the typed years and months, or "" when neither is typed or it is 0. */
const termMonthsText = (years: string, months: string): string => {
  if (years === "" && months === "") {
    return "";
  }
  const total = Number(years || 0) * 12 + Number(months || 0);
  return Number.isFinite(total) && total > 0 ? String(Math.round(total)) : "";
};

/**
 * The values the form would post, by field. A field the account's type does not show is empty, so
 * an edit that changes the type clears what the new type does not take. The balance is the shown
 * figure here; it is converted to the stored one only when it is sent. On a form that shows the
 * pot status, a pension also has its status ("true" or "false"), and a past pot's monthly amount is
 * empty, as web's Pension dialog; a form without it (isCurrent null) posts neither change. A child's
 * money is "true" or "false" for a type that can be one, and absent for any other: the server drops
 * the mark itself when the type changes.
 */
export function accountFormValues(state: AccountFormState): Record<string, string> {
  const set = accountFieldSet({
    type: state.type,
    name: state.name,
    accountSubtype: state.accountSubtype,
  });
  const ownership: AccountOwnership = set.joint && state.ownership === "joint" ? "joint" : "sole";
  const share = resolveSharePercent(ownership, state.sharePercent);
  const showsStatus = set.potStatus !== null && state.isCurrent !== null;
  const takesMonthly = set.monthlyContribution !== null && (!showsStatus || state.isCurrent);
  const values = {
    name: state.name,
    type: state.type,
    accountSubtype: set.kind ? state.accountSubtype : "",
    balance: state.balance,
    interestRate: set.interestRate || set.overdraft ? state.interestRate : "",
    monthlyContribution: takesMonthly ? state.monthlyContribution : "",
    studentLoanPlan: set.studentLoanPlan ? state.studentLoanPlan : "",
    creditLimit: set.creditFields || set.overdraft ? state.creditLimit : "",
    promoZeroPercentUntil: set.creditFields ? state.promoZeroPercentUntil : "",
    termMonths: set.mortgageFields ? termMonthsText(state.termYears, state.termExtraMonths) : "",
    fixedRateEndDate: set.mortgageFields ? state.fixedRateEndDate : "",
    repaymentType: set.mortgageFields ? state.repaymentType : "",
    linkedAccountId: set.mortgageFields ? state.linkedAccountId : "",
    ownership,
    sharePercent: share === null ? "" : String(share),
    heldBefore: String(state.heldBefore),
  };
  return {
    ...values,
    ...(showsStatus && { isCurrent: String(state.isCurrent) }),
    ...(set.childMoney && { childMoney: String(accountFormIsChildMoney(state)) }),
  };
}

/** A student loan cannot be saved without its repayment plan. */
export function accountFormNeedsPlan(state: AccountFormState): boolean {
  return accountFieldSet(state).studentLoanPlan && !state.studentLoanPlan;
}

// ---------------------------------------------------------------------------------------------
// The mortgage's property
// ---------------------------------------------------------------------------------------------

/** An account the mortgage could be linked to, as listed by the accounts read. */
interface LinkCandidate {
  id?: string;
  name?: string;
  type?: string;
  accountSubtype?: string | null;
}

export interface MortgageLinkChoices {
  /** The properties this mortgage can be on, for the link select. */
  linkable: Array<{ id: string; name: string }>;
  /** Whether the link select shows. */
  showLinkSelect: boolean;
  /** Adding a mortgage with no property to link asks what the home is worth instead. */
  showHomeValue: boolean;
  /** The property chosen: the one property when adding and nothing has been chosen. */
  linkedAccountId: string;
  /** The mortgage is buy to let, so its property is a rental. */
  propertyIsRental: boolean;
}

/**
 * Which properties a mortgage can be on, and what the form asks. A mortgage is on a home or, for
 * buy to let, a rental: the kind decides, else the name. Properties of that kind, and those with no
 * kind saved, are listed; the one the saved mortgage is linked to now is always listed. Adding a
 * mortgage with none to link asks for the property's value instead, and one is preselected until
 * the person chooses.
 */
export function mortgageLinkChoices(input: {
  state: AccountFormState;
  accounts: ReadonlyArray<LinkCandidate>;
  savedLinkedAccountId?: string | null;
  editing: boolean;
  linkTouched: boolean;
}): MortgageLinkChoices {
  const { state, accounts, savedLinkedAccountId, editing, linkTouched } = input;
  const set = accountFieldSet(state);
  const wantedKind = isBuyToLetAccount({
    name: state.name,
    accountSubtype: state.accountSubtype || null,
  })
    ? "rental"
    : "home";
  const linkable = set.mortgageFields
    ? accounts
        .filter(
          (a) =>
            a.type === "Property" &&
            a.id &&
            (!a.accountSubtype || a.accountSubtype === wantedKind || a.id === savedLinkedAccountId),
        )
        .map((a) => ({ id: a.id ?? "", name: a.name ?? "" }))
    : [];
  const adding = !editing && set.mortgageFields;
  return {
    linkable,
    showLinkSelect: set.mortgageFields && linkable.length > 0,
    showHomeValue: adding && linkable.length === 0,
    linkedAccountId:
      adding && !linkTouched && linkable.length === 1
        ? (linkable[0]?.id ?? "")
        : (accountFormValues(state).linkedAccountId as string),
    propertyIsRental: wantedKind === "rental",
  };
}

// ---------------------------------------------------------------------------------------------
// The body sent
// ---------------------------------------------------------------------------------------------

/**
 * The account fields a save sends. An add sends the fields its type shows (name, type and
 * ownership always; the kind, credit fields and plan when the type has them, even empty; anything
 * else when typed). An edit sends only what changed, and the share with a changed ownership, so a
 * share is never left behind on a sole one. The balance is sent as stored (minus the amount owed
 * for a debt) when the stored figure changed; an empty balance or share is never sent.
 */
export function accountFormToSend(input: {
  editing: boolean;
  opened: AccountFormState;
  current: AccountFormState;
  linkedAccountId: string;
}): Record<string, string> {
  const { editing, opened, current: state, linkedAccountId } = input;
  const set = accountFieldSet(state);
  const current: Record<string, string> = { ...accountFormValues(state), linkedAccountId };
  const toSend: Record<string, string> = editing
    ? (changedFields(accountFormValues(opened), current) as Record<string, string>)
    : Object.fromEntries(
        Object.entries(current).filter(
          ([key, value]) =>
            key === "name" ||
            key === "type" ||
            key === "ownership" ||
            (key === "accountSubtype" && set.kind !== null) ||
            (key === "creditLimit" && set.creditFields) ||
            (key === "promoZeroPercentUntil" && set.creditFields) ||
            (key === "studentLoanPlan" && set.studentLoanPlan) ||
            // A new pot is current unless marked past, and a new account already held unless it is
            // new money: the stored defaults, so only "false" is sent.
            (key === "childMoney"
              ? value === "true"
              : key === "isCurrent" || key === "heldBefore"
                ? value === "false"
                : value !== ""),
        ),
      );
  // Off is what an account without the mark already is, so it is sent only to take the mark away.
  if (editing && toSend.childMoney === "false" && !accountFormIsChildMoney(opened)) {
    delete toSend.childMoney;
  }
  if (editing && "ownership" in toSend && current.sharePercent !== "") {
    toSend.sharePercent = current.sharePercent as string;
  }
  // A type change re-derives the shown balance (withAccountType): when the stored figure is the
  // same, nothing is sent, so the server keeps the balance and writes no history row for it.
  if (
    editing &&
    "balance" in toSend &&
    state.balance !== "" &&
    opened.balance !== "" &&
    Number(accountBalanceStored(opened.type, opened.balance)) ===
      Number(accountBalanceStored(state.type, state.balance))
  ) {
    delete toSend.balance;
  }
  if ("balance" in toSend) {
    const stored = accountBalanceStored(state.type, toSend.balance ?? "");
    if (stored === "") {
      delete toSend.balance;
    } else {
      toSend.balance = stored;
    }
  }
  if (toSend.sharePercent === "") {
    delete toSend.sharePercent;
  }
  return toSend;
}

// ---------------------------------------------------------------------------------------------
// Reading a posted form back
// ---------------------------------------------------------------------------------------------

/** The optional account fields the add and edit forms post, as the backend takes them. */
export interface AccountFormFields {
  ownership?: "sole" | "joint";
  sharePercent?: number | null;
  accountSubtype?: string | null;
  studentLoanPlan?: string;
  balance?: number;
  creditLimit?: number | null;
  promoZeroPercentUntil?: string | null;
  interestRate?: number | null;
  monthlyContribution?: number | null;
  /** Mortgage only: whole months, 1 to 600. */
  termMonths?: number | null;
  /** Mortgage only (YYYY-MM-DD). */
  fixedRateEndDate?: string | null;
  /** Mortgage only. */
  repaymentType?: "repayment" | "interest-only" | null;
  /** Mortgage only: the Property account it is on. */
  linkedAccountId?: string | null;
  /** Pension only: false for a past pot. */
  isCurrent?: boolean;
  /** Saving and Investment only. */
  childMoney?: boolean;
  /** Already had, or owed, before it was added. */
  heldBefore?: boolean;
}

/** Money and percentages to 2 decimals: the API contract (E21) refuses more. */
const roundTo2dp = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

/** A field left out stays undefined (not sent); an empty field is null (cleared). */
const optionalText = (raw: string | null): string | null | undefined =>
  raw === null ? undefined : raw === "" ? null : raw;

const optionalMoney = (raw: string | null): number | null | undefined => {
  if (raw === null) {
    return undefined;
  }
  if (raw === "") {
    return null;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? roundTo2dp(value) : undefined;
};

const optionalTermMonths = (raw: string | null): number | null | undefined => {
  if (raw === null) {
    return undefined;
  }
  if (raw === "") {
    return null;
  }
  const value = Math.round(Number(raw));
  return Number.isFinite(value) && value >= 1 && value <= 600 ? value : undefined;
};

const optionalRepaymentType = (
  raw: string | null,
): "repayment" | "interest-only" | null | undefined => {
  if (raw === null) {
    return undefined;
  }
  if (raw === "") {
    return null;
  }
  return raw === "repayment" || raw === "interest-only" ? raw : undefined;
};

/** "true" or "false"; anything else is left out. */
const optionalFlag = (raw: string | null): boolean | undefined =>
  raw === "true" ? true : raw === "false" ? false : undefined;

/**
 * Reads the optional account fields from posted values (`get` returns null for a field not
 * posted), so every route that adds or edits an account sends the same body. Only fields with a
 * value are returned.
 */
export function accountFieldsFromValues(get: (key: string) => string | null): AccountFormFields {
  const rawOwnership = get("ownership");
  const ownership =
    rawOwnership === "joint" ? "joint" : rawOwnership === "sole" ? "sole" : undefined;
  const rawSharePercent = get("sharePercent");
  const sharePercent =
    ownership === "sole"
      ? null
      : rawSharePercent !== null &&
          rawSharePercent !== "" &&
          Number.isFinite(Number(rawSharePercent))
        ? Math.min(100, Math.max(1, Math.round(Number(rawSharePercent))))
        : undefined;
  const rawPlan = get("studentLoanPlan");
  const studentLoanPlan = rawPlan !== null && rawPlan !== "" ? rawPlan : undefined;
  const fields: AccountFormFields = {
    ownership,
    sharePercent,
    accountSubtype: optionalText(get("accountSubtype")),
    studentLoanPlan,
    // An empty balance is left out (create defaults it, update keeps it), never cleared.
    balance: optionalMoney(get("balance")) ?? undefined,
    creditLimit: optionalMoney(get("creditLimit")),
    promoZeroPercentUntil: optionalText(get("promoZeroPercentUntil")),
    interestRate: optionalMoney(get("interestRate")),
    monthlyContribution: optionalMoney(get("monthlyContribution")),
    termMonths: optionalTermMonths(get("termMonths")),
    fixedRateEndDate: optionalText(get("fixedRateEndDate")),
    repaymentType: optionalRepaymentType(get("repaymentType")),
    linkedAccountId: optionalText(get("linkedAccountId")),
    isCurrent: optionalFlag(get("isCurrent")),
    childMoney: optionalFlag(get("childMoney")),
    heldBefore: optionalFlag(get("heldBefore")),
  };
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  ) as AccountFormFields;
}

// ---------------------------------------------------------------------------------------------
// The request a save makes
// ---------------------------------------------------------------------------------------------

/** What a posted add or edit asks the backend for. */
export type AccountRequest =
  | { kind: "none" }
  | { kind: "create"; body: Record<string, unknown> }
  | {
      kind: "createWithProperty";
      body: { mortgage: Record<string, unknown>; property: { balance: number } };
    }
  | { kind: "update"; body: Record<string, unknown> };

/**
 * The request for posted account values. An add posts the name, type and fields; a mortgage added
 * with what its home is worth (above 0) and no property to link adds both together, linked, the
 * mortgage without its type. An edit sends the name and type only when posted, then the fields;
 * an edit with nothing in it is "none".
 */
export function accountRequestFrom(input: {
  editing: boolean;
  get: (key: string) => string | null;
  homeValue: number | null;
}): AccountRequest {
  const { editing, get, homeValue } = input;
  const name = get("name");
  const type = get("type");
  const fields = accountFieldsFromValues(get);
  if (editing) {
    const body: Record<string, unknown> = {
      ...(name !== null ? { name } : {}),
      ...(type !== null ? { type } : {}),
      ...fields,
    };
    return Object.keys(body).length === 0 ? { kind: "none" } : { kind: "update", body };
  }
  if (
    type === "Mortgage" &&
    homeValue !== null &&
    Number.isFinite(homeValue) &&
    homeValue > 0 &&
    !fields.linkedAccountId
  ) {
    const { linkedAccountId: _notLinked, ...mortgageFields } = fields;
    return {
      kind: "createWithProperty",
      body: { mortgage: { name, ...mortgageFields }, property: { balance: roundTo2dp(homeValue) } },
    };
  }
  return { kind: "create", body: { name, type, ...fields } };
}

// ---------------------------------------------------------------------------------------------
// The property "Add an estimate" adds
// ---------------------------------------------------------------------------------------------

export interface MortgageLike {
  id?: string | null;
  type?: string | null;
  name?: string | null;
  accountSubtype?: string | null;
  linkedAccountId?: string | null;
  ownership?: string | null;
  sharePercent?: number | null;
  updatedAt?: string | null;
}

/** What the "add property" dialog starts with: the property's kind, name and suggested share. */
export interface PropertyPrefill {
  name: string;
  subtype: "home" | "rental";
  ownership: AccountOwnership;
  sharePercent: number | null;
  linkMortgage?: { id: string; updatedAt?: string };
}

/**
 * The property "Add an estimate" adds (JO-6): for the one mortgage with no property linked (a
 * residential one first, else a buy-to-let one), a home or a rental with that mortgage's ownership
 * and share as a suggestion (decision 14 B), linked to it once saved. With no such mortgage, or
 * more than one that could be it, a home held solely and linked to nothing.
 */
export const propertyPrefillFor = (accounts: ReadonlyArray<MortgageLike>): PropertyPrefill => {
  const unlinked = accounts.filter((a) => a.type === "Mortgage" && a.id && !a.linkedAccountId);
  const residential = unlinked.filter((a) => !isBuyToLetAccount(a));
  const candidates = residential.length > 0 ? residential : unlinked;
  const mortgage = candidates.length === 1 ? candidates[0] : undefined;
  if (!mortgage?.id) {
    return { name: HOME_ESTIMATE_LABEL, subtype: "home", ownership: "sole", sharePercent: null };
  }
  const rental = isBuyToLetAccount(mortgage);
  const joint = mortgage.ownership === "joint";
  return {
    name: rental ? BUY_TO_LET_PROPERTY_LABEL : HOME_ESTIMATE_LABEL,
    subtype: rental ? "rental" : "home",
    ownership: joint ? "joint" : "sole",
    sharePercent: joint ? (mortgage.sharePercent ?? null) : null,
    linkMortgage: {
      id: mortgage.id,
      ...(mortgage.updatedAt ? { updatedAt: mortgage.updatedAt } : {}),
    },
  };
};
