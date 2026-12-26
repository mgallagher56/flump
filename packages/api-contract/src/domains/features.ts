import { PRODUCT } from "@flump/product";
import { z } from "zod";
import { IsoDate, IsoDateTime, Uuid } from "../primitives.js";
import type { ChangeKind } from "./imports.js";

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
 *
 * After `household`, the areas are in alphabetical order, here and in every list of them: a new area
 * goes in its own place, not at the end, so two branches that each add one do not clash.
 */
export const FEATURE_KEYS = [
  "pay",
  "budget",
  "budgetDates",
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
  "aiSetUp",
  "allowances",
  "appColours",
  "ask",
  "breathingRoomTarget",
  "business",
  "clearView",
  "dateReminders",
  "driveReceipts",
  "exampleView",
  "goalsInOrder",
  "helpCentre",
  "helpSignposts",
  "homeCharts",
  "homeWidget",
  "mailingList",
  "moneyInOut",
  "nextYearPlan",
  "overpayBesidePension",
  "parentalLeave",
  "plans",
  "plus",
  "plusForTwo",
  "receiptReading",
  "retirementFinalSalary",
  "retirementLifetimeIsa",
  "retirementLowerPay",
  "retirementMonthly",
  "retirementSpendingByAge",
  "splitCosts",
  "taxPot",
  "viewAccess",
  "yearPlan",
  "yearlyBills",
  "yourYear",
] as const;

export const FeatureKey = z.enum(FEATURE_KEYS);
export type FeatureKey = z.infer<typeof FeatureKey>;

/**
 * The readable name of each area, as the "Coming soon" pages on web and phone, the owner's rollout
 * page and the marketing site say it. One list, so every surface names an area the same way.
 */
export const FEATURE_NAME: Readonly<Record<FeatureKey, string>> = {
  pay: "Income",
  budget: "Budget",
  budgetDates: "Budget dates",
  checkIn: "Monthly check-in",
  calculators: "Calculators",
  savings: "Savings",
  savingsGoals: "Savings goals",
  accountsList: "Accounts",
  netWorthHistory: "Net worth history",
  debt: "Debt",
  mortgage: "Mortgage",
  mortgageEstimates: "Mortgage estimates",
  pension: "Pension",
  retirement: "Retirement plan",
  selfAssessment: "Self Assessment",
  workLog: "Work log and invoicing",
  imports: "Imports",
  bankSync: "Connected banks",
  connectAi: "Connect AI",
  household: "Household",
  aiSetUp: "Set-up with an AI app",
  allowances: "Tax allowances",
  appColours: "App colours",
  ask: "AI questions",
  breathingRoomTarget: "Breathing room target",
  business: "Business",
  clearView: "Clear view",
  dateReminders: "Date reminders",
  driveReceipts: "Receipts from Google Drive",
  exampleView: "Look around with an example",
  goalsInOrder: "Goals in order",
  helpCentre: "Help centre",
  helpSignposts: "Help with living costs",
  homeCharts: "Home charts",
  homeWidget: "Home screen widget",
  mailingList: "News by email",
  moneyInOut: "Money in and out",
  nextYearPlan: "Plan next year",
  overpayBesidePension: "Overpay beside a pension",
  parentalLeave: "Parental leave pay",
  plans: "Plan a change",
  plus: PRODUCT.paidPlan.name,
  plusForTwo: `${PRODUCT.paidPlan.name} for two`,
  receiptReading: "Fill in from a receipt",
  retirementFinalSalary: "Final salary or career average pensions",
  retirementLifetimeIsa: "Lifetime ISA bonus in retirement",
  retirementLowerPay: "Lower pay before retirement",
  retirementMonthly: "Retirement figures by month",
  retirementSpendingByAge: "Spending that changes with age",
  splitCosts: "Group expenses",
  taxPot: "Tax pot",
  viewAccess: "View-only access",
  yearPlan: "Year plan",
  yearlyBills: "Yearly and one-off bills",
  yourYear: "Your year",
};

/**
 * Where an area is in its rollout. `off`: nobody. `testers`: the admins (`BETA_ADMIN_USER_IDS`)
 * only. `on`: everyone.
 */
export const FEATURE_STATES = ["off", "testers", "on"] as const;
export const FeatureState = z.enum(FEATURE_STATES);
export type FeatureState = z.infer<typeof FeatureState>;

export function isFeatureKey(value: unknown): value is FeatureKey {
  return typeof value === "string" && (FEATURE_KEYS as ReadonlyArray<string>).includes(value);
}

const KnownFeatureKeyList = z
  .array(z.string())
  .transform((keys) => keys.filter(isFeatureKey))
  .pipe(z.array(FeatureKey));

/** GET /features: the areas switched on for the caller, in `FEATURE_KEYS` order. */
export const FeatureListResponse = z.strictObject({
  features: KnownFeatureKeyList,
});
export type FeatureListResponse = z.infer<typeof FeatureListResponse>;

/**
 * GET /features/public: the areas on for everyone, in `FEATURE_KEYS` order. Read with no sign-in
 * (the marketing site), so it holds area keys only: an area is listed when its flag is `on` and
 * its older switch, if it has one, is open to everyone. Never a user id or a tester-only area.
 */
export const PublicFeatureListResponse = z.strictObject({
  features: KnownFeatureKeyList,
});
export type PublicFeatureListResponse = z.infer<typeof PublicFeatureListResponse>;

/**
 * The review gate an area passes before it moves up a stage (plan "Flump feature flags and gradual
 * rollout"). Each step is a record the owner keeps by hand:
 * - `walkThrough`: the owner walked through it on the web and on a phone.
 * - `automatedTests`: the automated tests are green.
 * - `accessibility`: an accessibility check.
 * - `copy`: a copy check.
 * - `signOff`: tax or legal wording signed off, where the area has any.
 * - `phoneOffline`: offline use and sync checked on a real phone.
 * - `testerWeek`: at least two testers used it for a week with no blocking bugs.
 * The gate is advisory: the server records the steps and never refuses a state change for a
 * missing one.
 */
export const FEATURE_REVIEW_STEPS = [
  "walkThrough",
  "automatedTests",
  "accessibility",
  "copy",
  "signOff",
  "phoneOffline",
  "testerWeek",
] as const;
export const FeatureReviewStep = z.enum(FEATURE_REVIEW_STEPS);
export type FeatureReviewStep = z.infer<typeof FeatureReviewStep>;

export const FEATURE_REVIEW_NAME_MAX = 80;
export const FEATURE_REVIEW_LINK_MAX = 500;
export const FEATURE_REVIEW_NOTE_MAX = 500;

/**
 * An absolute `https://` link with a host and no spaces. A pattern rather than `URL`, so the same
 * check runs on the phone's JavaScript engine.
 */
const HTTPS_LINK_PATTERN =
  /^https:\/\/[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?(?::\d{1,5})?(?:[/?#]\S*)?$/;

/** One review step recorded for an area. `checkedBy` is the name typed, not a user id. */
export const FeatureReviewDto = z.strictObject({
  id: Uuid,
  step: FeatureReviewStep,
  checkedBy: z.string(),
  /** YYYY-MM-DD, the UK date the check was done. */
  checkedOn: IsoDate,
  link: z.string().nullable(),
  note: z.string().nullable(),
  createdAt: IsoDateTime,
});
export type FeatureReviewDto = z.infer<typeof FeatureReviewDto>;

/**
 * One area in the admin view. `state` is the state in force (the saved one, else the default);
 * `saved` says whether the owner set it, and `updatedAt` is when (null when unsaved). Reviews are
 * newest first.
 */
export const AdminFeatureDto = z.strictObject({
  key: FeatureKey,
  state: FeatureState,
  defaultState: FeatureState,
  saved: z.boolean(),
  updatedAt: IsoDateTime.nullable(),
  reviews: z.array(FeatureReviewDto),
});
export type AdminFeatureDto = z.infer<typeof AdminFeatureDto>;

const RawAdminFeatureDto = z.strictObject({
  key: z.string(),
  state: FeatureState,
  defaultState: FeatureState,
  saved: z.boolean(),
  updatedAt: IsoDateTime.nullable(),
  reviews: z.array(FeatureReviewDto),
});

/** GET /features/admin: every area, in `FEATURE_KEYS` order. Admins only. */
export const AdminFeatureListResponse = z.strictObject({
  features: z
    .array(RawAdminFeatureDto)
    .transform((items) => items.filter((item): item is AdminFeatureDto => isFeatureKey(item.key)))
    .pipe(z.array(AdminFeatureDto)),
});
export type AdminFeatureListResponse = z.infer<typeof AdminFeatureListResponse>;

/**
 * The area in an admin path. Any short string: a key the code does not have answers 404 from the
 * handler, as an unknown area, rather than a validation error.
 */
export const FeatureAdminParams = z.strictObject({ key: z.string().min(1).max(64) });
export type FeatureAdminParams = z.infer<typeof FeatureAdminParams>;

export const FeatureReviewParams = z.strictObject({ key: z.string().min(1).max(64), id: Uuid });
export type FeatureReviewParams = z.infer<typeof FeatureReviewParams>;

/** PUT /features/admin/:key/state. Answers the area as GET /features/admin shows it. */
export const SetFeatureStateRequest = z.strictObject({ state: FeatureState });
export type SetFeatureStateRequest = z.infer<typeof SetFeatureStateRequest>;

/**
 * POST /features/admin/:key/reviews. `checkedOn` may not be after today's UK date (the server
 * checks that). An empty note is stored as none.
 */
export const AddFeatureReviewRequest = z.strictObject({
  step: FeatureReviewStep,
  checkedBy: z.string().trim().min(1).max(FEATURE_REVIEW_NAME_MAX),
  checkedOn: IsoDate,
  link: z
    .string()
    .trim()
    .max(FEATURE_REVIEW_LINK_MAX)
    .regex(HTTPS_LINK_PATTERN, "must be an https:// link")
    .nullable()
    .optional(),
  note: z.string().trim().max(FEATURE_REVIEW_NOTE_MAX).nullable().optional(),
});
export type AddFeatureReviewRequest = z.infer<typeof AddFeatureReviewRequest>;

/** DELETE /features/admin/:key/reviews/:id */
export const DeleteFeatureReviewResponse = z.strictObject({
  success: z.literal(true),
});
export type DeleteFeatureReviewResponse = z.infer<typeof DeleteFeatureReviewResponse>;

/**
 * The area each kind of change-set change writes to (Connect AI's `stage_changes` and the import
 * commit), so a change set cannot write to an area that is off for the person. Accounts, balances
 * and profile figures serve every area and carry none.
 */
export const CHANGE_KIND_FEATURE: Readonly<Record<ChangeKind, FeatureKey | null>> = {
  work_log: "workLog",
  tax_record: "selfAssessment",
  budget_entry: "budget",
  invoice: "workLog",
  invoicing_settings: "workLog",
  account: null,
  balance: null,
  savings_goal: "savingsGoals",
  retirement_plan: "retirement",
  profile_finance: null,
  pay_hours_entry: null,
  debt_payoff_goal: "debt",
  business_cost: "business",
  business_payment: "business",
  check_in: "checkIn",
};
