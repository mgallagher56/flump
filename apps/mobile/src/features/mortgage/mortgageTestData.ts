/**
 * Tests only: the home owner of `apps/e2e/support/personas.ts` as the API answers for the Debt and
 * Mortgage screens (E12 S11), the same rows as the fixture server's `owner` scenario: a £186,000
 * repayment mortgage at 4.5% with 218 months left and £1,250 a month saved, fixed until July 2028,
 * on a £310,000 home; a £8,400 car loan at 7.9% (£265 a month) and a £1,200 credit card at 22.9%
 * (£40 a month); and the persona's budget. The clock is the check-in tests' (20 November 2026).
 */
import type { AccountListResponse } from "@flump/api-contract";
import { household } from "../check-in/checkInTestData";
import type { BudgetSeed, Household } from "../check-in/checkInTestData";

/** personas.ts `HOMEOWNER.budget`. */
const OWNER_BUDGET: ReadonlyArray<BudgetSeed> = [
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

type Account = AccountListResponse[number];

/** The stored mortgage fields the seed has no place for: the term and the fixed rate's end. */
const MORTGAGE_EXTRA: Partial<Account> = {
  termMonths: 218,
  fixedRateEndDate: "2028-07-20",
  repaymentType: "repayment",
};

/** The home owner's household, recorded this month, with the budget and the profile's facts. */
export function ownerHousehold(
  extra: { accounts?: (accounts: Array<Account>) => Array<Account> } = {},
): Household {
  const h = household(
    [
      { name: "Current account", type: "Current", balance: 3400, nov: 3400 },
      { name: "Easy access savings", type: "Saving", balance: 7600, nov: 7600 },
      { name: "Cash ISA", type: "Saving", balance: 10_000, nov: 10_000 },
      { name: "Home", type: "Property", balance: 310_000, nov: 310_000, accountSubtype: "home" },
      {
        name: "Residential mortgage",
        type: "Mortgage",
        balance: -186_000,
        nov: -186_000,
        interestRate: 4.5,
        monthlyContribution: 1250,
        accountSubtype: "residential_mortgage",
      },
      { name: "Workplace pension", type: "Pension", balance: 96_000, nov: 96_000 },
      {
        name: "Car loan",
        type: "Loan",
        balance: -8400,
        nov: -8400,
        interestRate: 7.9,
        monthlyContribution: 265,
      },
      {
        name: "Credit card",
        type: "Credit Card",
        balance: -1200,
        nov: -1200,
        interestRate: 22.9,
        monthlyContribution: 40,
      },
    ],
    undefined,
    OWNER_BUDGET,
  );
  const accounts = h.accounts.map((a) =>
    a.type === "Mortgage" ? ({ ...a, ...MORTGAGE_EXTRA } as Account) : a,
  );
  return {
    ...h,
    accounts: extra.accounts ? extra.accounts(accounts) : accounts,
    profile: {
      ...h.profile,
      employmentType: "employed",
      annualSalary: 58_000,
      monthlyTakeHome: 3450,
      taxRegion: "ENGLAND",
      housingStatus: "mortgage",
      monthlyHousingCost: 1250,
      hasMortgage: true,
    },
  };
}
