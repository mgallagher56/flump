/**
 * Canned `/v1` bodies (E12 S2c, and the monthly check-in's data since S3). Each is parsed with its contract schema whenever it is built: once
 * when the server starts, so a contract change that breaks a canned body stops the server (and its
 * tests) before any flow runs, and again on each request.
 */
import { randomUUID } from "node:crypto";
import {
  AccountDetailListResponse,
  AccountListResponse,
  BudgetEntryListResponse,
  ClientPolicyResponse,
  DEFAULT_HOME_SECTIONS,
  RetirementPlanResponse,
  SnapshotCheckInsResponse,
  StoredAccountType,
  UpsertSnapshotResponse,
  UserProfileResponse as UserProfileSchema,
} from "@flump/api-contract";
import type {
  AccountDetailDto,
  AccountWithDetailsDto,
  RetirementPlanDto,
  UpsertSnapshotRequest,
  UserProfileResponse,
} from "@flump/api-contract";
import {
  addCheckInMonths,
  buildCheckInSteps,
  compareCheckInMonths,
  getUkCalendarDate,
  SAMPLE_HOUSEHOLDS,
} from "@flump/finance-engine";
import type { CheckInStep } from "@flump/finance-engine";

/** The person the stand-in signs in. Made up; the address is on the reserved example.com domain. */
export const FIXTURE_PERSON = {
  firstName: "Sam",
  lastName: "Taylor",
  email: "sam.taylor@example.com",
} as const;

/**
 * The canned profile. `facts` are a household's own answers (salary, region, student loan and so
 * on, from `apps/e2e/support/personas.ts`), laid over the defaults.
 */
export function cannedProfile(
  userId: string,
  now: Date,
  facts: Partial<UserProfileResponse> = {},
): UserProfileResponse {
  return UserProfileSchema.parse({
    id: randomUUID(),
    userId,
    email: FIXTURE_PERSON.email,
    firstName: FIXTURE_PERSON.firstName,
    lastName: FIXTURE_PERSON.lastName,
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

export function cannedClientPolicy(minVersion: string) {
  const platform = { minVersion, recommendedVersion: minVersion };
  return ClientPolicyResponse.parse({ ios: platform, android: platform });
}

/* ------------------------------------------------------------------------------------------ */
/* Monthly check-in (E12 S3, plan section 9.6)                                                 */
/* ------------------------------------------------------------------------------------------ */

/** The account types the backend stores negative whatever sign was sent (BE-05). */
const LIABILITY_TYPES: ReadonlySet<string> = new Set([
  "Mortgage",
  "Credit Card",
  "Loan",
  "Student Loan",
]);

/** Whether the backend stores this type as minus the amount owed. */
export const isLiabilityType = (type: string): boolean => LIABILITY_TYPES.has(type);

/** The check-in's data: accounts (saved order), their monthly rows and the two check-in months. */
export interface CheckInStore {
  accounts: Array<AccountWithDetailsDto>;
  details: Array<AccountDetailDto>;
  latestStartedMonth: string | null;
  latestCompletedMonth: string | null;
  nextDetailId: number;
}

/** "YYYY-MM": the London calendar month of `now`. */
export function londonMonth(now: Date): string {
  return getUkCalendarDate(now).slice(0, 7);
}

/** "YYYY-MM-DD": the last day of a "YYYY-MM" month. */
function lastDayOfMonth(month: string): string {
  const [year, m] = month.split("-").map(Number) as [number, number];
  // Day 0 of the next month is the last day of this one.
  const day = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return `${month}-${String(day).padStart(2, "0")}`;
}

interface SeedAccount {
  name: string;
  type: AccountWithDetailsDto["type"];
  subtype: AccountWithDetailsDto["accountSubtype"];
  balance: number;
  /** The month before the previous one, when this account has it. */
  older?: number;
  mortgage?: { interestRate: number; monthlyContribution: number; termMonths: number };
}

/**
 * Saved order, which is not web's check-in order, so the app's sort is exercised. The mortgage's
 * balance equals its previous-month row, so the engine offers a calculated figure for it.
 */
const SEED: ReadonlyArray<SeedAccount> = [
  {
    name: "Mortgage",
    type: "Mortgage",
    subtype: "residential_mortgage",
    balance: -185_000,
    older: -185_400,
    mortgage: { interestRate: 4.5, monthlyContribution: 1100, termMonths: 300 },
  },
  { name: "Workplace pension", type: "Pension", subtype: null, balance: 48_000 },
  { name: "Credit card", type: "Credit Card", subtype: null, balance: -650, older: -820 },
  { name: "Current account", type: "Current", subtype: null, balance: 2400, older: 2100 },
  {
    name: "Stocks and shares ISA",
    type: "Investment",
    subtype: "stocks_and_shares_isa",
    balance: 15_500,
  },
  { name: "Easy access savings", type: "Saving", subtype: "easy_access", balance: 8200 },
];

/* ------------------------------------------------------------------------------------------ */
/* Home's households (E12 S5, plan section 9.8)                                                */
/* ------------------------------------------------------------------------------------------ */

/**
 * An account of a household from `apps/e2e/support/personas.ts`, copied here because that module
 * imports Playwright. `fixtures.test.ts` pins every figure to the source. As there, a liability's
 * balance is given positive (the backend stores it negative) and `monthlyChange` is how much the
 * balance grew each month.
 */
export interface PersonaAccount {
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

/** personas.ts `HISTORY_MONTHS`: months of history written before the current month. */
export const PERSONA_HISTORY_MONTHS = 6;

/** personas.ts `RENTER`: age 29, renting, a Plan 2 student loan and one credit card. */
export const RENTER_ACCOUNTS: ReadonlyArray<PersonaAccount> = [
  { name: "Current account", type: "Current", balance: 1300, monthlyChange: 20 },
  {
    name: "Easy access savings",
    type: "Saving",
    balance: 3200,
    interestRate: 4,
    monthlyContribution: 150,
    monthlyChange: 150,
  },
  {
    name: "Workplace pension",
    type: "Pension",
    balance: 9000,
    interestRate: 5,
    monthlyChange: 260,
  },
  {
    name: "Credit card",
    type: "Credit Card",
    balance: 1800,
    interestRate: 24.9,
    monthlyContribution: 60,
    monthlyChange: -35,
  },
  {
    name: "Student loan",
    type: "Student Loan",
    balance: 38_500,
    interestRate: 6.2,
    studentLoanPlan: "PLAN_2",
    monthlyChange: 120,
  },
];

/** personas.ts `HOMEOWNER`: age 44, a repayment mortgage, a car loan and a credit card. */
export const HOMEOWNER_ACCOUNTS: ReadonlyArray<PersonaAccount> = [
  { name: "Current account", type: "Current", balance: 3400, monthlyChange: 40 },
  {
    name: "Easy access savings",
    type: "Saving",
    balance: 7600,
    interestRate: 4,
    monthlyContribution: 200,
    monthlyChange: 220,
  },
  {
    name: "Cash ISA",
    type: "Saving",
    balance: 10_000,
    interestRate: 4.2,
    monthlyContribution: 100,
    monthlyChange: 135,
  },
  { name: "Home", type: "Property", balance: 310_000, monthlyChange: 500 },
  {
    name: "Residential mortgage",
    type: "Mortgage",
    balance: 186_000,
    interestRate: 4.5,
    termMonths: 218,
    monthlyContribution: 1250,
    fixedRateEndsInMonths: 20,
    monthlyChange: -550,
  },
  {
    name: "Workplace pension",
    type: "Pension",
    balance: 96_000,
    interestRate: 5,
    monthlyChange: 900,
  },
  {
    name: "Car loan",
    type: "Loan",
    balance: 8400,
    interestRate: 7.9,
    monthlyContribution: 265,
    termMonths: 34,
    monthlyChange: -210,
  },
  {
    name: "Credit card",
    type: "Credit Card",
    balance: 1200,
    interestRate: 22.9,
    monthlyContribution: 40,
    monthlyChange: -20,
  },
];

/** personas.ts `EVERYTHING`: age 52, joint home and mortgage, a rental flat, pensions and debts. */
export const EVERYTHING_ACCOUNTS: ReadonlyArray<PersonaAccount> = [
  {
    name: "Joint current account",
    type: "Current",
    balance: 4800,
    monthlyChange: 60,
    ownership: "joint",
    sharePercent: 50,
  },
  { name: "Personal current account", type: "Current", balance: 2350, monthlyChange: 25 },
  { name: "Business account", type: "Current", balance: 5600, monthlyChange: 180 },
  {
    name: "Easy access savings",
    type: "Saving",
    balance: 12_400,
    interestRate: 4.3,
    monthlyContribution: 250,
    monthlyChange: 290,
  },
  {
    name: "Cash ISA",
    type: "Saving",
    balance: 20_000,
    interestRate: 4.5,
    monthlyContribution: 300,
    monthlyChange: 370,
  },
  {
    name: "Stocks and shares ISA",
    type: "Investment",
    balance: 86_500,
    interestRate: 5,
    monthlyContribution: 500,
    monthlyChange: 860,
  },
  {
    name: "General investment account",
    type: "Investment",
    balance: 31_200,
    interestRate: 5,
    monthlyChange: 130,
  },
  {
    name: "Home",
    type: "Property",
    balance: 525_000,
    monthlyChange: 900,
    ownership: "joint",
    sharePercent: 50,
  },
  {
    name: "Residential mortgage",
    type: "Mortgage",
    balance: 312_000,
    interestRate: 4.2,
    termMonths: 240,
    monthlyContribution: 1924,
    fixedRateEndsInMonths: 4,
    monthlyChange: -820,
    ownership: "joint",
    sharePercent: 50,
  },
  { name: "Rental flat", type: "Property", balance: 230_000, monthlyChange: 250 },
  {
    name: "Buy-to-let mortgage",
    type: "Mortgage",
    balance: 138_000,
    interestRate: 5.4,
    termMonths: 204,
    monthlyContribution: 621,
    fixedRateEndsInMonths: 26,
    monthlyChange: 0,
  },
  {
    name: "Workplace pension",
    type: "Pension",
    balance: 241_000,
    interestRate: 5,
    monthlyChange: 2100,
  },
  {
    name: "Personal pension",
    type: "Pension",
    balance: 58_700,
    interestRate: 5,
    monthlyContribution: 250,
    monthlyChange: 480,
  },
  {
    name: "Rewards credit card",
    type: "Credit Card",
    balance: 2650,
    interestRate: 23.9,
    monthlyContribution: 400,
    monthlyChange: -60,
  },
  {
    name: "Car finance",
    type: "Loan",
    balance: 14_300,
    interestRate: 6.9,
    monthlyContribution: 395,
    termMonths: 40,
    monthlyChange: -310,
  },
  {
    name: "Student loan",
    type: "Student Loan",
    balance: 6100,
    interestRate: 4.3,
    studentLoanPlan: "PLAN_1",
    monthlyChange: -120,
  },
];

/** The renter's accounts with no debt: the pension pots take the strip's second card (S5b). */
const PENSION_ONLY_ACCOUNTS: ReadonlyArray<PersonaAccount> = RENTER_ACCOUNTS.filter(
  (a) => a.type !== "Credit Card" && a.type !== "Student Loan",
);

/** A budget row of a persona (personas.ts `SeedBudgetEntry`), copied as the accounts are. */
export interface PersonaBudgetRow {
  name: string;
  category: string;
  amount: number;
  isIncome?: boolean;
  isEssential?: boolean;
  ownership?: "sole" | "joint";
  sharePercent?: number;
}

/** personas.ts `RENTER.budget`. None of it is linked: the income is typed. */
export const RENTER_BUDGET: ReadonlyArray<PersonaBudgetRow> = [
  { name: "Salary after tax", category: "income", amount: 2085, isIncome: true },
  { name: "Rent", category: "housing", amount: 950, isEssential: true },
  { name: "Council tax", category: "bills", amount: 115, isEssential: true },
  { name: "Energy", category: "bills", amount: 80, isEssential: true },
  { name: "Phone and broadband", category: "bills", amount: 40, isEssential: true },
  { name: "Groceries", category: "expenses", amount: 250, isEssential: true },
  { name: "Travel", category: "expenses", amount: 120, isEssential: true },
  { name: "Eating out", category: "expenses", amount: 90 },
  { name: "Subscriptions", category: "expenses", amount: 25 },
  { name: "Everything else", category: "expenses", amount: 80 },
  { name: "Credit card payment", category: "bills", amount: 60, isEssential: true },
  { name: "Easy access savings", category: "savings", amount: 150 },
];

/** personas.ts `HOMEOWNER.budget`. */
export const HOMEOWNER_BUDGET: ReadonlyArray<PersonaBudgetRow> = [
  { name: "Salary after tax", category: "income", amount: 3450, isIncome: true },
  { name: "Mortgage payment", category: "housing", amount: 1250, isEssential: true },
  { name: "Council tax", category: "bills", amount: 190, isEssential: true },
  { name: "Energy", category: "bills", amount: 140, isEssential: true },
  { name: "Water", category: "bills", amount: 45, isEssential: true },
  { name: "Phone and broadband", category: "bills", amount: 55, isEssential: true },
  { name: "Home insurance", category: "bills", amount: 30, isEssential: true },
  { name: "Car loan payment", category: "bills", amount: 265, isEssential: true },
  { name: "Groceries", category: "expenses", amount: 520, isEssential: true },
  { name: "Travel", category: "expenses", amount: 180, isEssential: true },
  { name: "Eating out", category: "expenses", amount: 120 },
  { name: "Subscriptions", category: "expenses", amount: 40 },
  { name: "Everything else", category: "expenses", amount: 180 },
  { name: "Cash ISA", category: "savings", amount: 100 },
  { name: "Easy access savings", category: "savings", amount: 200 },
];

/** personas.ts `EVERYTHING.budget`. */
export const EVERYTHING_BUDGET: ReadonlyArray<PersonaBudgetRow> = [
  { name: "Salary after tax", category: "income", amount: 4310, isIncome: true },
  { name: "Self-employed work", category: "income", amount: 1100, isIncome: true },
  { name: "Rent from the flat", category: "income", amount: 1150, isIncome: true },
  {
    name: "Mortgage payment",
    category: "housing",
    amount: 1924,
    isEssential: true,
    ownership: "joint",
    sharePercent: 50,
  },
  { name: "Buy-to-let mortgage", category: "housing", amount: 621, isEssential: true },
  {
    name: "Council tax",
    category: "bills",
    amount: 260,
    isEssential: true,
    ownership: "joint",
    sharePercent: 50,
  },
  {
    name: "Energy",
    category: "bills",
    amount: 210,
    isEssential: true,
    ownership: "joint",
    sharePercent: 50,
  },
  {
    name: "Water",
    category: "bills",
    amount: 60,
    isEssential: true,
    ownership: "joint",
    sharePercent: 50,
  },
  { name: "Phone and broadband", category: "bills", amount: 85, isEssential: true },
  { name: "Home insurance", category: "bills", amount: 45, isEssential: true },
  { name: "Landlord insurance", category: "bills", amount: 32, isEssential: true },
  { name: "Car finance payment", category: "bills", amount: 395, isEssential: true },
  { name: "Credit card payment", category: "bills", amount: 400, isEssential: true },
  {
    name: "Groceries",
    category: "expenses",
    amount: 780,
    isEssential: true,
    ownership: "joint",
    sharePercent: 50,
  },
  { name: "Travel", category: "expenses", amount: 240, isEssential: true },
  { name: "Childcare and school costs", category: "expenses", amount: 520, isEssential: true },
  { name: "Eating out", category: "expenses", amount: 180 },
  { name: "Subscriptions", category: "expenses", amount: 65 },
  { name: "Holidays", category: "expenses", amount: 300 },
  { name: "Gifts and celebrations", category: "expenses", amount: 90 },
  { name: "Everything else", category: "expenses", amount: 250 },
  { name: "Cash ISA", category: "savings", amount: 300 },
  { name: "Easy access savings", category: "savings", amount: 250 },
  { name: "Stocks and shares ISA", category: "savings", amount: 500 },
  { name: "Personal pension", category: "savings", amount: 250 },
];

/** personas.ts `RENTER.profile`'s answers the budget's take-home line is worked out from. */
export const RENTER_FACTS = {
  employmentType: "employed",
  annualSalary: 32_000,
  monthlyTakeHome: 2085,
  taxRegion: "ENGLAND",
  studentLoanPlans: ["PLAN_2"],
  housingStatus: "renting",
  monthlyHousingCost: 950,
  pensionPercent: 5,
  pensionEmployerPercent: 4,
  isSalarySacrifice: false,
} as const satisfies Partial<UserProfileResponse>;

/** personas.ts `HOMEOWNER.profile`'s answers, as `RENTER_FACTS`. */
export const HOMEOWNER_FACTS = {
  employmentType: "employed",
  annualSalary: 58_000,
  monthlyTakeHome: 3450,
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  housingStatus: "mortgage",
  monthlyHousingCost: 1250,
  pensionPercent: 8,
  pensionEmployerPercent: 5,
  isSalarySacrifice: false,
} as const satisfies Partial<UserProfileResponse>;

/*
 * The marketing site's "Paying a mortgage" sample household (`SAMPLE_HOUSEHOLDS.homeowner` in
 * finance-engine, owner, 16 December 2026): GBP 35,000 a year, GBP 40,000 net worth. Read from the
 * package, never copied, so the app's store screenshots and the site show the same household.
 * The sample is one month; the six months of history before it (as the personas have) move each
 * account by what a month does to it: savings by the budget's saving, the pension by the
 * contributions, a debt by its payment less a month's interest, the home not at all.
 */
const SAMPLE_HOMEOWNER = SAMPLE_HOUSEHOLDS.homeowner;
/** Rounded to pence (`round2` below is declared after these module-level values are built). */
const toPence = (n: number) => Math.round(n * 100) / 100;
const sampleBudgetRow = (category: string) =>
  SAMPLE_HOMEOWNER.fixture.budget.find((row) => row.category === category)?.amount ?? 0;

/** What a month does to one of the sample's accounts (see above). */
function sampleMonthlyChange(account: {
  type: string;
  balance: number;
  interestRate?: number | null;
  monthlyContribution?: number | null;
}): number {
  const { profile } = SAMPLE_HOMEOWNER.fixture;
  const repaid = (payment: number) =>
    toPence(payment - (account.balance * (account.interestRate ?? 0)) / 100 / 12);
  switch (account.type) {
    case "Saving":
      return sampleBudgetRow("savings");
    case "Pension":
      return toPence(
        ((profile.annualSalary ?? 0) *
          ((profile.pensionPercent ?? 0) + (SAMPLE_HOMEOWNER.pensionEmployerPercent ?? 0))) /
          100 /
          12,
      );
    case "Mortgage":
      return -repaid(profile.monthlyHousingCost ?? 0);
    case "Credit Card":
    case "Loan":
      return -repaid(account.monthlyContribution ?? 0);
    default:
      return 0;
  }
}

/** The sample homeowner's accounts, as a persona's (a debt's balance given positive). */
const SAMPLE_HOMEOWNER_ACCOUNTS: ReadonlyArray<PersonaAccount> =
  SAMPLE_HOMEOWNER.fixture.accounts.map((account) => {
    const { name, type } = account;
    if (!name || !type) {
      throw new Error("A sample account has no name or type");
    }
    const balance = Math.abs(Number(account.balance));
    const interestRate = account.interestRate == null ? undefined : Number(account.interestRate);
    const monthlyContribution =
      account.monthlyContribution == null ? undefined : Number(account.monthlyContribution);
    return {
      name,
      type: StoredAccountType.parse(type),
      balance,
      monthlyChange: sampleMonthlyChange({ type, balance, interestRate, monthlyContribution }),
      interestRate,
      monthlyContribution,
      fixedRateEndDate: account.fixedRateEndDate ?? undefined,
    };
  });

/** The sample homeowner's budget rows. */
export const SAMPLE_HOMEOWNER_BUDGET: ReadonlyArray<PersonaBudgetRow> =
  SAMPLE_HOMEOWNER.fixture.budget.map((row) => ({
    name: row.name,
    category: row.category,
    amount: row.amount,
    isIncome: row.isIncome,
    isEssential: row.isEssential,
  }));

/** The sample homeowner's profile answers, as `RENTER_FACTS`. */
export const SAMPLE_HOMEOWNER_FACTS = {
  employmentType: SAMPLE_HOMEOWNER.fixture.profile.employmentType,
  annualSalary: SAMPLE_HOMEOWNER.fixture.profile.annualSalary,
  monthlyTakeHome: sampleBudgetRow("income"),
  taxRegion: SAMPLE_HOMEOWNER.fixture.profile.taxRegion,
  studentLoanPlans: UserProfileSchema.shape.studentLoanPlans.parse(
    SAMPLE_HOMEOWNER.fixture.profile.studentLoanPlans,
  ),
  housingStatus: SAMPLE_HOMEOWNER.fixture.profile.housingStatus,
  monthlyHousingCost: SAMPLE_HOMEOWNER.fixture.profile.monthlyHousingCost,
  pensionPercent: SAMPLE_HOMEOWNER.fixture.profile.pensionPercent,
  pensionEmployerPercent: SAMPLE_HOMEOWNER.pensionEmployerPercent,
  isSalarySacrifice: SAMPLE_HOMEOWNER.fixture.profile.isSalarySacrifice,
} satisfies Partial<UserProfileResponse>;

/** personas.ts `EVERYTHING.profile`'s answers, as `RENTER_FACTS`. */
export const EVERYTHING_FACTS = {
  employmentType: "employed",
  annualSalary: 74_000,
  monthlyTakeHome: 4310,
  taxRegion: "ENGLAND",
  studentLoanPlans: ["PLAN_1"],
  secondIncomeMonthly: 1100,
  hasRentalIncome: true,
  rentalIncomeMonthly: 1150,
  housingStatus: "mortgage",
  monthlyHousingCost: 1680,
  propertyOwnershipShare: 50,
  pensionPercent: 7,
  pensionEmployerPercent: 7,
  isSalarySacrifice: true,
} as const satisfies Partial<UserProfileResponse>;

/**
 * The saved budget as `GET /budget-entries` answers it, parsed with the contract's schema. With
 * `linkTakeHome` the income row is linked to take-home pay: its stored amount is 0 and never read,
 * as the backend stores it, and the engine works the line out from the profile.
 */
export function cannedBudgetEntries(
  userId: string,
  now: Date,
  rows: ReadonlyArray<PersonaBudgetRow>,
  { linkTakeHome = false }: { linkTakeHome?: boolean } = {},
): BudgetEntryListResponse {
  const iso = now.toISOString();
  return BudgetEntryListResponse.parse(
    rows.map((row) => {
      const linked = linkTakeHome && row.isIncome === true;
      return {
        id: randomUUID(),
        userId,
        category: row.category,
        name: row.name,
        amount: linked ? 0 : row.amount,
        frequency: "monthly",
        isIncome: row.isIncome ?? false,
        isPrimaryIncome: row.isIncome ?? false,
        isEssential: row.isEssential ?? false,
        notes: null,
        isDefault: false,
        ownership: row.ownership ?? "sole",
        sharePercent: row.sharePercent ?? null,
        linkKind: linked ? "take_home" : null,
        linkAccountId: null,
        createdAt: iso,
        updatedAt: iso,
      };
    }),
  );
}

const round2 = (n: number) => Math.round(n * 100) / 100;
/** As the backend stores it: a liability negative whatever sign was sent (BE-05). */
const stored = (type: string, value: number) =>
  LIABILITY_TYPES.has(type) ? -Math.abs(value) : value;

/**
 * A persona's store as personas.ts seeds it: today's balances, and the six months before this one
 * recorded through the check-in (`max(0, balance - monthlyChange * monthsBack)`, as `planFor`), the
 * last of them completed. Nothing is recorded this month.
 */
function buildPersonaStore(
  userId: string,
  now: Date,
  seeds: ReadonlyArray<PersonaAccount>,
): CheckInStore {
  const iso = now.toISOString();
  const current = londonMonth(now);
  const accounts = AccountListResponse.parse(
    seeds.map((seed) => ({
      id: randomUUID(),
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
  for (let back = PERSONA_HISTORY_MONTHS; back >= 1; back -= 1) {
    const month = addCheckInMonths(current, -back);
    const [year, m] = month.split("-").map(Number) as [number, number];
    accounts.forEach((account, i) => {
      const seed = seeds[i] as PersonaAccount;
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
    });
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

/** The stores the data scenarios read: several Home scenarios share the renter's accounts. */
export type CheckInStoreKind =
  | "ok"
  | "empty"
  | "owner"
  | "sample-homeowner"
  | "everything"
  | "renter"
  | "pension-only"
  | "joint"
  | "twoMonths";

/* ------------------------------------------------------------------------------------------ */
/* The accounts screens' households (E12 S6, plan section 9.9)                                  */
/* ------------------------------------------------------------------------------------------ */

/** An account with its balance, the month before and the month before that, as stored. */
interface TwoMonthSeed {
  name: string;
  type: AccountWithDetailsDto["type"];
  subtype: AccountWithDetailsDto["accountSubtype"];
  balance: number;
  previous: number;
  older: number;
  ownership: "sole" | "joint";
  sharePercent: number | null;
}

/**
 * `joint`: a joint 50% mortgage and home, an overdrawn current account and savings (acceptance 6
 * and 7). Today: own 4,000 + half of 310,000 = 159,000; owe 350 overdrawn + half of 186,000 =
 * 93,350; net worth 65,650. `home-data.test.ts` pins every figure.
 */
const JOINT_ACCOUNTS: ReadonlyArray<TwoMonthSeed> = [
  {
    name: "Residential mortgage",
    type: "Mortgage",
    subtype: "residential_mortgage",
    balance: -186_000,
    previous: -186_550,
    older: -187_100,
    ownership: "joint",
    sharePercent: 50,
  },
  {
    name: "Home",
    type: "Property",
    subtype: "home",
    balance: 310_000,
    previous: 309_500,
    older: 309_000,
    ownership: "joint",
    sharePercent: 50,
  },
  {
    name: "Current account",
    type: "Current",
    subtype: null,
    balance: -350,
    previous: -200,
    older: 120,
    ownership: "sole",
    sharePercent: null,
  },
  {
    name: "Easy access savings",
    type: "Saving",
    subtype: "easy_access",
    balance: 4000,
    previous: 3900,
    older: 3800,
    ownership: "sole",
    sharePercent: null,
  },
];

/** `twoMonths`: two recorded months only, so history shows its sentence, not a chart. */
const TWO_MONTH_ACCOUNTS: ReadonlyArray<TwoMonthSeed> = [
  {
    name: "Current account",
    type: "Current",
    subtype: null,
    balance: 1300,
    previous: 1200,
    older: 1000,
    ownership: "sole",
    sharePercent: null,
  },
  {
    name: "Easy access savings",
    type: "Saving",
    subtype: "easy_access",
    balance: 2150,
    previous: 2100,
    older: 2000,
    ownership: "sole",
    sharePercent: null,
  },
];

/** A store with today's balances and the two months before this one recorded, the last completed. */
function buildTwoMonthStore(
  userId: string,
  now: Date,
  seeds: ReadonlyArray<TwoMonthSeed>,
): CheckInStore {
  const iso = now.toISOString();
  const previous = addCheckInMonths(londonMonth(now), -1);
  const older = addCheckInMonths(londonMonth(now), -2);
  const accounts = AccountListResponse.parse(
    seeds.map((seed) => ({
      id: randomUUID(),
      name: seed.name,
      type: seed.type,
      accountSubtype: seed.subtype,
      balance: seed.balance,
      interestRate: null,
      monthlyContribution: null,
      creditLimit: null,
      promoZeroPercentUntil: null,
      termMonths: null,
      fixedRateEndDate: null,
      isCurrent: true,
      currency: "GBP",
      studentLoanPlan: null,
      ownership: seed.ownership,
      sharePercent: seed.sharePercent,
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
  accounts.forEach((account, i) => {
    const seed = seeds[i] as TwoMonthSeed;
    for (const [month, value] of [
      [older, seed.older],
      [previous, seed.previous],
    ] as const) {
      const [year, m] = month.split("-").map(Number) as [number, number];
      details.push({
        id: nextDetailId++,
        accountId: account.id,
        userId,
        year,
        month: m,
        value,
        asOfDate: lastDayOfMonth(month),
        source: "manual",
        importBatchId: null,
        updatedAt: iso,
      });
    }
  });
  return {
    accounts,
    details: AccountDetailListResponse.parse(details),
    latestStartedMonth: previous,
    latestCompletedMonth: previous,
    nextDetailId,
  };
}

/**
 * A fresh check-in store, every body parsed with its contract schema. `empty` has no accounts,
 * no rows and no check-in months; `owner` and `renter` are the home-owning and renting households
 * of `apps/e2e/support/personas.ts` with six recorded months; `pension-only` is the renter without
 * the credit card and the student loan; `joint` and `twoMonths` are the accounts screens'
 * households (S6). Ids are made at runtime, so each reset has new ones.
 */
export function buildCheckInStore(userId: string, now: Date, kind: CheckInStoreKind): CheckInStore {
  if (kind === "joint") {
    return buildTwoMonthStore(userId, now, JOINT_ACCOUNTS);
  }
  if (kind === "twoMonths") {
    return buildTwoMonthStore(userId, now, TWO_MONTH_ACCOUNTS);
  }
  if (kind === "owner") {
    return buildPersonaStore(userId, now, HOMEOWNER_ACCOUNTS);
  }
  if (kind === "sample-homeowner") {
    return buildPersonaStore(userId, now, SAMPLE_HOMEOWNER_ACCOUNTS);
  }
  if (kind === "everything") {
    return buildPersonaStore(userId, now, EVERYTHING_ACCOUNTS);
  }
  if (kind === "renter") {
    return buildPersonaStore(userId, now, RENTER_ACCOUNTS);
  }
  if (kind === "pension-only") {
    return buildPersonaStore(userId, now, PENSION_ONLY_ACCOUNTS);
  }
  if (kind === "empty") {
    return {
      accounts: [],
      details: [],
      latestStartedMonth: null,
      latestCompletedMonth: null,
      nextDetailId: 1,
    };
  }
  const iso = now.toISOString();
  const previous = addCheckInMonths(londonMonth(now), -1);
  const older = addCheckInMonths(londonMonth(now), -2);
  const accounts = AccountListResponse.parse(
    SEED.map((seed) => ({
      id: randomUUID(),
      name: seed.name,
      type: seed.type,
      accountSubtype: seed.subtype,
      balance: seed.balance,
      interestRate: seed.mortgage?.interestRate ?? null,
      monthlyContribution: seed.mortgage?.monthlyContribution ?? null,
      creditLimit: null,
      promoZeroPercentUntil: null,
      termMonths: seed.mortgage?.termMonths ?? null,
      fixedRateEndDate: null,
      isCurrent: true,
      currency: "GBP",
      studentLoanPlan: null,
      ownership: "sole",
      sharePercent: null,
      linkedAccountId: null,
      repaymentType: seed.mortgage ? "repayment" : null,
      connectionId: null,
      createdAt: iso,
      updatedAt: iso,
      details: [],
    })),
  );
  let nextDetailId = 1;
  const row = (accountId: string, month: string, value: number): AccountDetailDto => {
    const [year, m] = month.split("-").map(Number) as [number, number];
    return {
      id: nextDetailId++,
      accountId,
      userId,
      year,
      month: m,
      value,
      asOfDate: lastDayOfMonth(month),
      source: "manual",
      importBatchId: null,
      updatedAt: iso,
    };
  };
  const details: Array<AccountDetailDto> = [];
  accounts.forEach((account, i) => {
    const seed = SEED[i] as SeedAccount;
    if (seed.older !== undefined) {
      details.push(row(account.id, older, seed.older));
    }
    details.push(row(account.id, previous, seed.balance));
  });
  return {
    accounts,
    details: AccountDetailListResponse.parse(details),
    latestStartedMonth: previous,
    latestCompletedMonth: previous,
    nextDetailId,
  };
}

/** The engine's check-in steps for a store in the London month of `now` (what the app shows). */
export function checkInStepsFor(store: CheckInStore, now: Date): Array<CheckInStep> {
  return buildCheckInSteps(store.accounts, store.details, londonMonth(now));
}

export function cannedAccounts(store: CheckInStore): AccountListResponse {
  return AccountListResponse.parse(store.accounts.map((a) => ({ ...a, details: [] })));
}

/**
 * The `malformed` answer: the accounts with the first one's balance taken out after parsing, the
 * one field Home cannot do without, so the app must show that it is out of step.
 */
export function malformedAccounts(store: CheckInStore): Array<unknown> {
  return cannedAccounts(store).map((a, i) => {
    if (i > 0) {
      return a;
    }
    const { balance: _balance, ...rest } = a;
    return rest;
  });
}

export function cannedAccountDetails(store: CheckInStore): AccountDetailListResponse {
  return AccountDetailListResponse.parse(store.details);
}

export function cannedCheckIns(store: CheckInStore): SnapshotCheckInsResponse {
  return SnapshotCheckInsResponse.parse({
    latestCompletedMonth: store.latestCompletedMonth,
    latestStartedMonth: store.latestStartedMonth,
  });
}

/** Why a snapshot write was refused, in the backend's terms. */
export type SnapshotWriteError =
  | { status: 400; code: "validation_failed"; message: string }
  | { status: 404; code: "not_found"; message: string };

const later = (a: string | null, b: string) =>
  a === null || compareCheckInMonths(b, a) > 0 ? b : a;

/**
 * Applies `PUT /snapshots/:month` the way the backend does: liabilities stored negative, one row
 * per account and month, the balance moved by a current-month write, and the check-in months
 * moved by `checkIn` and `complete`. Checks everything before changing anything.
 */
export function applySnapshot(
  store: CheckInStore,
  userId: string,
  month: string,
  body: UpsertSnapshotRequest,
  now: Date,
): UpsertSnapshotResponse | SnapshotWriteError {
  const current = londonMonth(now);
  const today = getUkCalendarDate(now);
  const byId = new Map(store.accounts.map((a) => [a.id, a]));
  const seen = new Set<string>();
  for (const v of body.values) {
    const id = v.accountId.toLowerCase();
    if (seen.has(id)) {
      return {
        status: 400,
        code: "validation_failed",
        message: "an account can appear only once per request",
      };
    }
    seen.add(id);
    if (v.asOfDate !== undefined && (v.asOfDate.slice(0, 7) !== month || v.asOfDate > today)) {
      return {
        status: 400,
        code: "validation_failed",
        message: "asOfDate must fall inside the month",
      };
    }
  }
  if ([...seen].some((id) => !byId.has(id))) {
    return { status: 404, code: "not_found", message: "Account not found" };
  }

  const iso = now.toISOString();
  const [year, m] = month.split("-").map(Number) as [number, number];
  const defaultDate = month === current ? today : lastDayOfMonth(month);
  const written = body.values.map((v) => {
    const account = byId.get(v.accountId.toLowerCase()) as AccountWithDetailsDto;
    const value = LIABILITY_TYPES.has(account.type) ? -Math.abs(v.value) : v.value;
    const source = v.source ?? "manual";
    const asOfDate = v.asOfDate ?? defaultDate;
    const existing = store.details.find(
      (d) => d.accountId === account.id && d.year === year && d.month === m,
    );
    if (existing) {
      Object.assign(existing, { value, source, asOfDate, updatedAt: iso });
    } else {
      store.details.push({
        id: store.nextDetailId++,
        accountId: account.id,
        userId,
        year,
        month: m,
        value,
        asOfDate,
        source,
        importBatchId: null,
        updatedAt: iso,
      });
    }
    if (month === current) {
      Object.assign(account, { balance: value, updatedAt: iso });
    }
    return { accountId: account.id, value, asOfDate, source };
  });

  if (body.complete === true) {
    // The backend's started month is the latest check-in row, finished or not.
    store.latestStartedMonth = later(store.latestStartedMonth, month);
    store.latestCompletedMonth = later(store.latestCompletedMonth, month);
  } else if (body.checkIn === true && written.length > 0) {
    store.latestStartedMonth = later(store.latestStartedMonth, month);
  }
  return UpsertSnapshotResponse.parse({
    month,
    values: written,
    completed: body.complete === true,
  });
}

/**
 * The years of birth the Retirement page reads (S21). personas.ts works them out from its clock
 * (`birthYear(29)` and `birthYear(44)`); the fixture server's clock is 2026, so they are fixed here.
 */
export const RENTER_BIRTH_YEAR = 1997;
export const HOMEOWNER_BIRTH_YEAR = 1982;

/** A saved plan's own fields (E12 S21): what differs from the default plan. */
export type RetirementPlanFields = Partial<
  Omit<RetirementPlanDto, "id" | "userId" | "createdAt" | "updatedAt">
>;

/**
 * The home owner's saved retirement plan (S21): retire at 65, plan to 90, the State Pension at 67
 * on 35 qualifying years and a typed target of £30,000 a year. The app's tests read the same plan
 * (`src/features/retirement/retirementTestData.ts`, `OWNER_PLAN`), so a flow sees what Jest checks.
 */
export const OWNER_RETIREMENT_PLAN: RetirementPlanFields = {
  retirementAge: 65,
  planToAge: 90,
  statePensionAge: 67,
  statePensionQualifyingYears: 35,
  target: { kind: "typed", yearlyAmount: 30_000 },
};

/** The renter's saved plan (`RENTER_PLAN`): retire at 68, a forecast of £11,500 and no target. */
export const RENTER_RETIREMENT_PLAN: RetirementPlanFields = {
  retirementAge: 68,
  planToAge: 95,
  statePensionAge: 68,
  statePensionAnnualForecastGbp: 11_500,
};

/** The pension-only household's saved plan (`PENSION_ONLY_PLAN`): no State Pension details. */
export const PENSION_ONLY_RETIREMENT_PLAN: RetirementPlanFields = {
  retirementAge: 67,
  planToAge: 92,
};

/**
 * `GET /v1/retirement-plan` (S21), parsed with its schema. With fields, a saved plan with the
 * app's tests' rates (2%, 4% and 6% growth, 2.5% inflation); without, the default plan the backend
 * answers before the first save (`retirement.service.ts`: no id, no times, 2%, 5% and 8% growth,
 * 2% inflation). The person's id is in it, as the backend sends it.
 */
export function cannedRetirementPlan(
  userId: string,
  fields?: RetirementPlanFields,
): RetirementPlanResponse {
  const saved = fields !== undefined;
  const at = "2026-11-01T09:00:00.000Z";
  return RetirementPlanResponse.parse({
    plan: {
      id: saved ? "8d0f1f6e-1b2c-4d3e-9f40-5a6b7c8d9e01" : null,
      userId,
      retirementAge: null,
      planToAge: null,
      target: null,
      housingOverride: null,
      statePensionAge: null,
      statePensionAnnualForecastGbp: null,
      statePensionQualifyingYears: null,
      growthRates: saved
        ? { lower: 0.02, middle: 0.04, higher: 0.06 }
        : { lower: 0.02, middle: 0.05, higher: 0.08 },
      inflationRate: saved ? 0.025 : 0.02,
      cashSavingsNominalRate: null,
      realRentGrowthRate: 0,
      excludedAccountIds: [],
      spendingSteps: [],
      finalSalaryPensions: [],
      createdAt: saved ? at : null,
      updatedAt: saved ? at : null,
      ...fields,
    },
  });
}
