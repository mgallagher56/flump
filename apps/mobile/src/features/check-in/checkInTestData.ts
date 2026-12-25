/**
 * Tests only: a household for the check-in tests, every body parsed with its contract schema. Ids
 * are made at runtime. The clock is fixed at 20 November 2026 (London), so the check-in month is
 * 2026-11, history is in September and October, and nothing is recorded in November yet.
 */
import { randomUUID } from "node:crypto";
import {
  AccountDetailListResponse,
  AccountListResponse,
  BudgetEntryListResponse,
  FEATURE_KEYS,
  INTRO_KEYS,
  SnapshotCheckInsResponse,
  UpsertSnapshotRequest,
  UserProfileResponse,
} from "@flump/api-contract";
import { fail } from "../../data/fakeApi";
import type { FakeRoute } from "../../data/fakeApi";

export const NOW = () => new Date("2026-11-20T12:00:00Z");
export const MONTH = "2026-11";

type AccountType = AccountListResponse[number]["type"];

interface Seed {
  name: string;
  type: AccountType;
  balance: number;
  oct?: number;
  sep?: number;
  /** Already recorded in the check-in month (a resumed or finished check-in). */
  nov?: number;
  interestRate?: number;
  monthlyContribution?: number;
  /** A card's limit, or a current account's arranged overdraft limit. */
  creditLimit?: number;
  /** Other recorded months of 2026, by month number (May is 5). */
  months?: Readonly<Partial<Record<number, number>>>;
  /** How a month's figure was given, by month number; "manual" when not named. */
  sources?: Readonly<Partial<Record<number, "manual" | "calculated" | "confirmed">>>;
  accountSubtype?: AccountListResponse[number]["accountSubtype"];
  childMoney?: boolean;
  /** Already had before it was added; false (as an account from before the question) when left out. */
  heldBefore?: boolean;
  ownership?: "sole" | "joint";
  sharePercent?: number | null;
  /** The day the person closed it, "YYYY-MM-DD". */
  closedOn?: string;
}

/** Saved order, which is not the check-in's order, so the engine's sort shows. */
export const SEEDS: ReadonlyArray<Seed> = [
  {
    name: "Mortgage",
    type: "Mortgage",
    balance: -185_000,
    oct: -185_000,
    sep: -185_400,
    interestRate: 4.5,
    monthlyContribution: 1100,
  },
  { name: "Workplace pension", type: "Pension", balance: 48_000, oct: 48_000 },
  { name: "Credit card", type: "Credit Card", balance: -650, oct: -650 },
  { name: "Current account", type: "Current", balance: 1204, oct: 1204, sep: 1100 },
  { name: "Stocks and shares ISA", type: "Investment", balance: 15_500, oct: 15_500 },
  { name: "Easy access savings", type: "Saving", balance: 8200, oct: 8200 },
];

/** A saved budget row (Home's strip, S5b). */
export interface BudgetSeed {
  name: string;
  category: string;
  amount: number;
  /** Defaults to monthly. */
  frequency?: "monthly" | "annual" | "weekly";
  isIncome?: boolean;
  isEssential?: boolean;
  linkKind?: "take_home" | "housing" | "savings" | "debt";
}

export interface Household {
  accounts: AccountListResponse;
  budgetEntries: BudgetEntryListResponse;
  details: AccountDetailListResponse;
  checkIns: SnapshotCheckInsResponse;
  profile: UserProfileResponse;
  idOf(name: string): string;
}

export function household(
  seeds: ReadonlyArray<Seed> = SEEDS,
  checkIns: SnapshotCheckInsResponse = {
    latestCompletedMonth: "2026-10",
    latestStartedMonth: "2026-10",
  },
  budget: ReadonlyArray<BudgetSeed> = [],
): Household {
  const iso = NOW().toISOString();
  const userId = `user_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
  const accounts = AccountListResponse.parse(
    seeds.map((s) => ({
      id: randomUUID(),
      name: s.name,
      type: s.type,
      balance: s.balance,
      interestRate: s.interestRate ?? null,
      monthlyContribution: s.monthlyContribution ?? null,
      ...(s.creditLimit !== undefined && { creditLimit: s.creditLimit }),
      termMonths: null,
      fixedRateEndDate: null,
      isCurrent: true,
      currency: "GBP",
      studentLoanPlan: null,
      accountSubtype: s.accountSubtype ?? null,
      childMoney: s.childMoney ?? false,
      heldBefore: s.heldBefore ?? false,
      ownership: s.ownership ?? "sole",
      sharePercent: s.sharePercent ?? null,
      connectionId: null,
      closedOn: s.closedOn ?? null,
      createdAt: iso,
      updatedAt: iso,
      details: [],
    })),
  );
  let id = 1;
  const details = AccountDetailListResponse.parse(
    accounts.flatMap((a, i) => {
      const s = seeds[i] as Seed;
      const rows = [];
      const months = new Map<number, number | undefined>(
        Object.entries(s.months ?? {}).map(([m, v]) => [Number(m), v] as const),
      );
      for (const [month, value] of [
        [9, s.sep],
        [10, s.oct],
        [11, s.nov],
      ] as const) {
        if (value !== undefined) {
          months.set(month, value);
        }
      }
      for (const [month, value] of [...months].sort((x, y) => x[0] - y[0])) {
        if (value === undefined) {
          continue;
        }
        rows.push({
          id: id++,
          accountId: a.id,
          userId,
          year: 2026,
          month,
          value,
          asOfDate: `2026-${String(month).padStart(2, "0")}-28`,
          source: s.sources?.[month] ?? "manual",
          importBatchId: null,
          updatedAt: iso,
        });
      }
      return rows;
    }),
  );
  const profile = UserProfileResponse.parse({
    id: randomUUID(),
    userId,
    email: "sam.taylor@example.com",
    firstName: "Sam",
    lastName: "Taylor",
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
    dashboardWidgets: [],
    dashboardWidgetOrder: [],
    hasResetFinancialData: false,
    onboardingCompleted: true,
    taxRegion: null,
    birthYear: null,
    checkInDay: null,
    studentLoanPlans: null,
    housingStatus: null,
    monthlyHousingCost: null,
    monthlyOtherOutgoings: null,
    netWorthCountsProperty: true,
    netWorthCountsStudentLoan: false,
    // Turned on, so the figures written for these accounts (pensions included) stay as worked out.
    netWorthCountsPension: true,
    partnerMode: false,
    // A set-up person who has seen the tour and every section's first-visit intro, as the
    // carry-over marks them for sections already in use; an intro's own tests say otherwise.
    introsSeen: INTRO_KEYS.filter((key) => key !== "setup"),
    createdAt: iso,
    updatedAt: iso,
  });
  const budgetEntries = BudgetEntryListResponse.parse(
    budget.map((b) => ({
      id: randomUUID(),
      userId,
      category: b.category,
      name: b.name,
      // A linked line's stored amount is 0 and never read, as the backend stores it.
      amount: b.linkKind ? 0 : b.amount,
      frequency: b.frequency ?? "monthly",
      isIncome: b.isIncome ?? false,
      isPrimaryIncome: false,
      isEssential: b.isEssential ?? false,
      notes: null,
      isDefault: false,
      ownership: "sole",
      sharePercent: null,
      linkKind: b.linkKind ?? null,
      linkAccountId: null,
      createdAt: iso,
      updatedAt: iso,
    })),
  );
  const byName = new Map(accounts.map((a) => [a.name, a.id.toLowerCase()]));
  return {
    accounts,
    budgetEntries,
    details,
    checkIns: SnapshotCheckInsResponse.parse(checkIns),
    profile,
    idOf: (name) => byName.get(name) ?? "",
  };
}

/**
 * The four reads, Home's budget read and the save, as the backend answers them. A save is checked against the
 * contract's request schema here too, and answers as the backend does (debts stored negative).
 */
export function routes(h: Household, overrides: Record<string, FakeRoute> = {}) {
  const base: Record<string, FakeRoute> = {
    "GET /accounts": () => h.accounts,
    "GET /account-details": () => h.details,
    "GET /user-profile": () => h.profile,
    "GET /snapshots/check-ins": () => h.checkIns,
    "GET /budget-entries": () => h.budgetEntries,
    // No goals unless a test names some (Savings and the account page read them).
    "GET /account-goals": () => ({ goals: [] }),
    "GET /user-profile/pay-history": () => ({ entries: [] }),
    // Every area open, as before the rollout flags; a test closes one with its own route. The charts
    // on Home stay closed, because they read more than the rest of Home: their own tests open them.
    "GET /features": () => ({ features: FEATURE_KEYS.filter((key) => key !== "homeCharts") }),
    [`PUT /snapshots/${MONTH}`]: (body) => {
      const parsed = UpsertSnapshotRequest.safeParse(body);
      if (!parsed.success) {
        fail("client", 400, "validation_failed");
      }
      return {
        month: MONTH,
        values: parsed.data.values.map((v) => ({
          accountId: v.accountId,
          value: v.value,
          asOfDate: "2026-11-20",
          source: v.source ?? "manual",
        })),
        completed: parsed.data.complete === true,
      };
    },
  };
  return { ...base, ...overrides };
}
