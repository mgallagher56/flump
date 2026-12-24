/**
 * The made-up people a visitor can look around as (owner, 24 December 2026), each as the engine's
 * sample households are: a profile, accounts and a monthly budget. Their words are in
 * `@flump/copy/example`; the tests here check that the two name the same figures.
 */
import { DEFAULT_ENABLED_PAGES, StoredAccountType, UserProfileResponse } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { EXAMPLE_IDS } from "@flump/copy/example";
import type { ExampleId } from "@flump/copy/example";
import {
  INCOME_CATEGORY,
  NET_WORTH_BASIS_WITH_PENSION,
  SAMPLE_HOUSEHOLDS,
} from "@flump/finance-engine";
import type { SampleHousehold } from "@flump/finance-engine";
import type { SavedAccount, SavedBudgetRow } from "./savedFigures.js";

/** A household as the engine's samples hold it, with what the apps save beside it. */
type Household = Pick<SampleHousehold, "fixture" | "pensionEmployerPercent">;

interface ExamplePerson {
  readonly household: Household;
  /** Set with the figures: the retirement pages need an age. */
  readonly age: number;
  readonly goal: { readonly label: string; readonly targetAmount: number };
  /** Months left on the mortgage. */
  readonly mortgageTermMonths?: number;
  /** The saved retirement plan. A yearly target is in today's money. */
  readonly retirement: { readonly retirementAge: number; readonly targetYearly: number };
  /** The pages switched off for them. */
  readonly pagesOff: ReadonlyArray<string>;
  /** The areas the example is about: it is offered once every one is open to everyone. */
  readonly needs: ReadonlyArray<FeatureKey>;
}

/** The budget category of card and loan payments. */
const DEBT_CATEGORY = "debt";
const SAVINGS_CATEGORY = "savings";

const budgetRow = (category: string, name: string, amount: number, isEssential = false) => ({
  id: name,
  category,
  name,
  amount,
  frequency: "monthly" as const,
  isIncome: category === INCOME_CATEGORY,
  isEssential,
});

/**
 * "Renting" (figures approved by the owner, 24 December 2026): GBP 30,000 PAYE in England with a 5%
 * workplace pension (net pay), so the take-home is 30,000 - 1,500 pension - 3,186 income tax
 * ((28,500 - 12,570) x 20%) - 1,394.40 National Insurance ((30,000 - 12,570) x 8%) = 23,919.60 a
 * year, 1,993.30 a month, 1,993. The 2026/27 and 2027/28 thresholds give the same.
 *
 * Outgoings 750 + 260 + 25 + 260 + 120 + 180 + 50 + 150 = 1,795, so 198 is left over. Net worth
 * with the pension counted: 2,000 + 5,000 - 1,000 = 6,000.
 */
const RENTING: Household = {
  pensionEmployerPercent: 3,
  fixture: {
    netWorthBasis: NET_WORTH_BASIS_WITH_PENSION,
    profile: {
      annualSalary: 30_000,
      employmentType: "employed",
      taxRegion: "ENGLAND",
      studentLoanPlans: [],
      pensionPercent: 5,
      isSalarySacrifice: false,
      housingStatus: "renting",
      monthlyHousingCost: 750,
    },
    accounts: [
      {
        id: "savings",
        name: "Easy access savings",
        type: "Saving",
        balance: 2000,
        interestRate: 4,
      },
      { id: "pension", name: "Workplace pension", type: "Pension", balance: 5000 },
      {
        id: "card",
        name: "Credit card",
        type: "Credit Card",
        balance: 1000,
        interestRate: 22.9,
        monthlyContribution: 50,
      },
    ],
    details: [],
    budget: [
      budgetRow(INCOME_CATEGORY, "Salary (net)", 1993),
      budgetRow("housing", "Rent", 750, true),
      budgetRow("bills", "Council tax and energy", 260, true),
      budgetRow("bills", "Phone and streaming", 25),
      budgetRow("expenses", "Groceries", 260, true),
      budgetRow("expenses", "Bus and train", 120, true),
      budgetRow("expenses", "Going out", 180),
      budgetRow(DEBT_CATEGORY, "Card payment", 50, true),
      budgetRow("savings", "Saving", 150),
    ],
    taxRecords: [],
  },
};

export const EXAMPLE_PEOPLE: Readonly<Record<ExampleId, ExamplePerson>> = {
  renting: {
    household: RENTING,
    age: 29,
    goal: { label: "Emergency savings", targetAmount: 4000 },
    retirement: { retirementAge: 68, targetYearly: 20_000 },
    pagesOff: ["mortgage"],
    needs: ["budget", "savings", "accountsList"],
  },
  // The marketing site's own sample, so the site and the example show the same household.
  mortgage: {
    household: SAMPLE_HOUSEHOLDS.homeowner,
    age: 36,
    goal: { label: "Emergency savings", targetAmount: 7000 },
    // 155,000 at 4.19% costs 541.21 of interest in the first month, and 800 a month clears it in
    // ln(800 / (800 - 541.21)) / ln(1 + 0.0419 / 12) = 1.1286 / 0.003486 = 324 months, 27 years.
    mortgageTermMonths: 324,
    retirement: { retirementAge: 68, targetYearly: 24_000 },
    pagesOff: [],
    needs: ["budget", "accountsList", "mortgage", "debt"],
  },
};

/** The examples to offer, given the areas open to everyone. */
export function examplesOffered(open: ReadonlyArray<FeatureKey>): Array<ExampleId> {
  return EXAMPLE_IDS.filter((id) => EXAMPLE_PEOPLE[id].needs.every((key) => open.includes(key)));
}

const toPence = (n: number) => Math.round(n * 100) / 100;

const budgetTotal = ({ fixture }: Household, category: string) =>
  fixture.budget.reduce((sum, row) => (row.category === category ? sum + row.amount : sum), 0);

/**
 * What a month does to an account, which is how its history is drawn back from today: savings grow
 * by the budget's saving, a pension by the contributions, a debt falls by its payment less a
 * month's interest, and a home does not change.
 */
function monthlyChange(
  household: Household,
  account: {
    type: string;
    balance: number;
    interestRate?: number;
    monthlyContribution?: number;
  },
): number {
  const { profile } = household.fixture;
  const repaid = (payment: number) =>
    toPence(payment - (account.balance * (account.interestRate ?? 0)) / 100 / 12);
  switch (account.type) {
    case "Saving":
      return budgetTotal(household, SAVINGS_CATEGORY);
    case "Pension":
      return toPence(
        ((profile.annualSalary ?? 0) *
          ((profile.pensionPercent ?? 0) + (household.pensionEmployerPercent ?? 0))) /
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

const numberOr = (value: number | string | null | undefined) =>
  value === null || value === undefined ? undefined : Number(value);

/** A sample household's accounts, as saved. */
export function householdAccounts(household: Household): Array<SavedAccount> {
  return household.fixture.accounts.map((account) => {
    const { name, type } = account;
    if (!name || !type) {
      throw new Error("A sample account has no name or type");
    }
    const saved = {
      name,
      type: StoredAccountType.parse(type),
      balance: Math.abs(Number(account.balance)),
      interestRate: numberOr(account.interestRate),
      monthlyContribution: numberOr(account.monthlyContribution),
    };
    return {
      ...saved,
      monthlyChange: monthlyChange(household, saved),
      fixedRateEndDate: account.fixedRateEndDate ?? undefined,
    };
  });
}

/** A sample household's budget, as saved. */
export function householdBudget({ fixture }: Household): Array<SavedBudgetRow> {
  return fixture.budget.map(({ name, category, amount, isIncome, isEssential }) => ({
    name,
    category,
    amount,
    isIncome,
    isEssential,
  }));
}

/**
 * An example's accounts, with what somebody who has finished setting up would have added: what goes
 * into the savings each month, and the mortgage's years left and payment.
 */
export function exampleAccounts({ household, mortgageTermMonths }: ExamplePerson) {
  return householdAccounts(household).map((account): SavedAccount => {
    switch (account.type) {
      case "Saving":
        return { ...account, monthlyContribution: budgetTotal(household, SAVINGS_CATEGORY) };
      case "Mortgage":
        return {
          ...account,
          termMonths: mortgageTermMonths,
          monthlyContribution: household.fixture.profile.monthlyHousingCost ?? undefined,
        };
      default:
        return account;
    }
  });
}

/**
 * An example's budget with its lines linked to the saved pay, housing cost, savings and debts, as
 * the app adds them: left unlinked, Budget would ask for each of them to be added. A debt line reads
 * one account, so the payments are one line for each debt.
 */
export function exampleBudget(
  { household }: ExamplePerson,
  accounts: ReadonlyArray<{
    id: string;
    name: string;
    type: string;
    monthlyContribution: number | null;
  }>,
): Array<SavedBudgetRow> {
  const saving = accounts.find(({ type }) => type === "Saving");
  const debts = accounts.filter(({ type }) => type === "Credit Card" || type === "Loan");
  return householdBudget(household).flatMap((row): Array<SavedBudgetRow> => {
    switch (row.category) {
      case INCOME_CATEGORY:
        return [{ ...row, link: { kind: "take_home" } }];
      case "housing":
        return [{ ...row, link: { kind: "housing" } }];
      case SAVINGS_CATEGORY:
        return [{ ...row, link: { kind: "savings", accountId: saving?.id } }];
      case DEBT_CATEGORY:
        return debts.map(({ id, name, monthlyContribution }) => ({
          ...row,
          name,
          amount: monthlyContribution ?? 0,
          isEssential: true,
          link: { kind: "debt", accountId: id },
        }));
      default:
        return [row];
    }
  });
}

/** A sample household's own answers on its profile. */
export function householdFacts(household: Household) {
  const { profile } = household.fixture;
  return {
    employmentType: profile.employmentType,
    annualSalary: profile.annualSalary,
    monthlyTakeHome: budgetTotal(household, INCOME_CATEGORY),
    taxRegion: profile.taxRegion,
    studentLoanPlans: UserProfileResponse.shape.studentLoanPlans.parse(profile.studentLoanPlans),
    housingStatus: profile.housingStatus,
    monthlyHousingCost: profile.monthlyHousingCost,
    pensionPercent: profile.pensionPercent,
    pensionEmployerPercent: household.pensionEmployerPercent,
    isSalarySacrifice: profile.isSalarySacrifice,
  } satisfies Partial<UserProfileResponse>;
}

/** The pages an example has on. */
export const pagesOn = ({ pagesOff }: ExamplePerson): Array<string> =>
  DEFAULT_ENABLED_PAGES.filter((key) => !pagesOff.includes(key));
