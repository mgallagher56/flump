/**
 * A made-up person's saved figures, as the `/v1` reads answer them: each body is parsed with its
 * contract schema, so a contract change that breaks one fails its tests. Also the phone's end-to-end
 * stand-in builds its households with these.
 */
import {
  AccountDetailListResponse,
  AccountListResponse,
  BudgetEntryListResponse,
  DEFAULT_HOME_SECTIONS,
  RetirementPlanResponse,
  UserProfileResponse as UserProfileSchema,
} from "@flump/api-contract";
import type {
  AccountDetailDto,
  AccountWithDetailsDto,
  BudgetEntryLinkKind,
  RetirementPlanDto,
  UserProfileResponse,
} from "@flump/api-contract";
import { addCheckInMonths, getUkCalendarDate } from "@flump/finance-engine";

/** Gives each saved row its id: random for a test server, always the same for an example. */
export type NewId = () => string;

/**
 * The profile of somebody who has finished set-up. `facts` are their own answers (name, salary,
 * region, student loan and so on), laid over the defaults.
 */
export function savedProfile(
  userId: string,
  now: Date,
  newId: NewId,
  facts: Partial<UserProfileResponse> = {},
): UserProfileResponse {
  return UserProfileSchema.parse({
    id: newId(),
    userId,
    email: null,
    firstName: null,
    lastName: null,
    avatarUrl: null,
    currency: "GBP",
    country: "GB",
    employmentType: null,
    annualSalary: null,
    monthlyTakeHome: null,
    secondIncomeMonthly: null,
    hasRentalIncome: false,
    rentalIncomeMonthly: null,
    hasMortgage: false,
    mortgageType: "repayment",
    propertyOwnershipShare: 100,
    pensionPercent: null,
    pensionEmployerPercent: null,
    isSalarySacrifice: null,
    isSalarySacrificeEmployerNi: false,
    setupChecklistCompletedSteps: [],
    setupChecklistDismissed: false,
    customBudgetCategories: [],
    enabledPages: [],
    dashboardWidgets: [...DEFAULT_HOME_SECTIONS],
    dashboardWidgetOrder: [],
    hasResetFinancialData: false,
    onboardingCompleted: true,
    taxRegion: null,
    birthYear: null,
    checkInDay: null,
    childBenefitChildren: null,
    breathingRoomTargetMonths: null,
    taxPotAccountId: null,
    taxPotPaymentsOnAccount: false,
    studentLoanPlans: null,
    housingStatus: null,
    monthlyHousingCost: null,
    monthlyOtherOutgoings: null,
    netWorthCountsProperty: true,
    netWorthCountsStudentLoan: false,
    // Turned on, so the figures written for these accounts (pensions included) stay as worked out.
    netWorthCountsPension: true,
    partnerMode: false,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    ...facts,
  });
}

/** The account types the backend stores negative whatever sign was sent (BE-05). */
const LIABILITY_TYPES: ReadonlySet<string> = new Set([
  "Mortgage",
  "Credit Card",
  "Loan",
  "Student Loan",
]);

/** Whether the backend stores this type as minus the amount owed. */
export const isLiabilityType = (type: string): boolean => LIABILITY_TYPES.has(type);

/** "YYYY-MM": the London calendar month of `now`. */
export function londonMonth(now: Date): string {
  return getUkCalendarDate(now).slice(0, 7);
}

/** The numbers in a "YYYY-MM" month. */
const yearAndMonth = (month: string) => ({
  year: Number(month.slice(0, 4)),
  month: Number(month.slice(5, 7)),
});

/** "YYYY-MM-DD": the last day of a "YYYY-MM" month. */
export function lastDayOfMonth(month: string): string {
  const { year, month: m } = yearAndMonth(month);
  // Day 0 of the next month is the last day of this one.
  const day = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return `${month}-${String(day).padStart(2, "0")}`;
}

/** What is saved: accounts (saved order), their monthly rows and the two check-in months. */
export interface SavedStore {
  accounts: Array<AccountWithDetailsDto>;
  details: Array<AccountDetailDto>;
  latestStartedMonth: string | null;
  latestCompletedMonth: string | null;
  nextDetailId: number;
}

/**
 * An account as it stands today. What is owed is given positive (the backend stores it negative)
 * and `monthlyChange` is how much the balance grew each month.
 */
export interface SavedAccount {
  name: string;
  type: AccountWithDetailsDto["type"];
  balance: number;
  monthlyChange: number;
  interestRate?: number;
  monthlyContribution?: number;
  termMonths?: number;
  studentLoanPlan?: "PLAN_1" | "PLAN_2";
  ownership?: "sole" | "joint";
  sharePercent?: number;
  /** Months from now to the end of the fixed rate; the date is that month's last day. */
  fixedRateEndsInMonths?: number;
  /** The fixed rate's end as a date, for a household whose date does not move with the clock. */
  fixedRateEndDate?: string;
}

/** The months of history recorded before the current month. */
export const HISTORY_MONTHS = 6;

/** One monthly line of the budget. */
export interface SavedBudgetRow {
  name: string;
  category: string;
  amount: number;
  isIncome?: boolean;
  isEssential?: boolean;
  ownership?: "sole" | "joint";
  sharePercent?: number;
  /** The saved figure the line reads, with its account for a savings or debt line. */
  link?: { kind: BudgetEntryLinkKind; accountId?: string };
}

/**
 * The saved budget as `GET /budget-entries` answers it, parsed with the contract's schema. With
 * `linkTakeHome` the income row is linked to take-home pay: its stored amount is 0 and never read,
 * as the backend stores it, and the engine works the line out from the profile. A row with its own
 * `link` is stored the same way.
 */
export function savedBudget(
  userId: string,
  now: Date,
  newId: NewId,
  rows: ReadonlyArray<SavedBudgetRow>,
  { linkTakeHome = false }: { linkTakeHome?: boolean } = {},
): BudgetEntryListResponse {
  const iso = now.toISOString();
  return BudgetEntryListResponse.parse(
    rows.map((row) => {
      const link = row.link ?? (linkTakeHome && row.isIncome ? { kind: "take_home" } : null);
      return {
        id: newId(),
        userId,
        category: row.category,
        name: row.name,
        amount: link ? 0 : row.amount,
        frequency: "monthly",
        isIncome: row.isIncome ?? false,
        isPrimaryIncome: row.isIncome ?? false,
        isEssential: row.isEssential ?? false,
        notes: null,
        isDefault: false,
        ownership: row.ownership ?? "sole",
        sharePercent: row.sharePercent ?? null,
        linkKind: link?.kind ?? null,
        linkAccountId: row.link?.accountId ?? null,
        createdAt: iso,
        updatedAt: iso,
      };
    }),
  );
}

const round2 = (n: number) => Math.round(n * 100) / 100;
/** As the backend stores it: a liability negative whatever sign was sent (BE-05). */
const stored = (type: string, value: number) => (isLiabilityType(type) ? -Math.abs(value) : value);

/**
 * A person's store: today's balances, and the six months before this one
 * recorded through the check-in (`max(0, balance - monthlyChange * monthsBack)`), the
 * last of them completed. Nothing is recorded this month.
 */
export function savedStore(
  userId: string,
  now: Date,
  newId: NewId,
  seeds: ReadonlyArray<SavedAccount>,
): SavedStore {
  const iso = now.toISOString();
  const current = londonMonth(now);
  const accounts = AccountListResponse.parse(
    seeds.map((seed) => ({
      id: newId(),
      name: seed.name,
      type: seed.type,
      accountSubtype: null,
      balance: stored(seed.type, seed.balance),
      interestRate: seed.interestRate ?? null,
      monthlyContribution: seed.monthlyContribution ?? null,
      creditLimit: null,
      promoZeroPercentUntil: null,
      termMonths: seed.termMonths ?? null,
      fixedRateEndDate:
        seed.fixedRateEndDate ??
        (seed.fixedRateEndsInMonths
          ? lastDayOfMonth(addCheckInMonths(current, seed.fixedRateEndsInMonths))
          : null),
      isCurrent: true,
      currency: "GBP",
      studentLoanPlan: seed.studentLoanPlan ?? null,
      ownership: seed.ownership ?? "sole",
      sharePercent: seed.sharePercent ?? null,
      linkedAccountId: null,
      repaymentType: seed.type === "Mortgage" ? "repayment" : null,
      connectionId: null,
      createdAt: iso,
      updatedAt: iso,
      details: [],
    })),
  );
  let nextDetailId = 1;
  const details: Array<AccountDetailDto> = [];
  for (let back = HISTORY_MONTHS; back >= 1; back -= 1) {
    const month = addCheckInMonths(current, -back);
    const { year, month: m } = yearAndMonth(month);
    for (const [i, account] of accounts.entries()) {
      const seed = seeds[i];
      if (!seed) {
        continue;
      }
      details.push({
        id: nextDetailId++,
        accountId: account.id,
        userId,
        year,
        month: m,
        value: stored(seed.type, round2(Math.max(0, seed.balance - seed.monthlyChange * back))),
        asOfDate: lastDayOfMonth(month),
        source: "manual",
        importBatchId: null,
        updatedAt: iso,
      });
    }
  }
  const previous = addCheckInMonths(current, -1);
  return {
    accounts,
    details: AccountDetailListResponse.parse(details),
    latestStartedMonth: previous,
    latestCompletedMonth: previous,
    nextDetailId,
  };
}

/**
 * The retirement plan. With no `fields` it is the plan the backend answers before the first save
 * (`retirement.service.ts`: no id, no times, 2%, 5% and 8% growth, 2% inflation).
 */
export function savedRetirementPlan(
  userId: string,
  fields: Partial<RetirementPlanDto> = {},
): RetirementPlanResponse {
  return RetirementPlanResponse.parse({
    plan: {
      id: null,
      userId,
      retirementAge: null,
      planToAge: null,
      target: null,
      housingOverride: null,
      statePensionAge: null,
      statePensionAnnualForecastGbp: null,
      statePensionQualifyingYears: null,
      growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 },
      inflationRate: 0.02,
      cashSavingsNominalRate: null,
      realRentGrowthRate: 0,
      excludedAccountIds: [],
      spendingSteps: [],
      finalSalaryPensions: [],
      createdAt: null,
      updatedAt: null,
      ...fields,
    },
  });
}
