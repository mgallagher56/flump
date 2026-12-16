import { DEFAULT_NET_WORTH_BASIS } from "../net-worth-basis.js";
import { monthlyBudgetRow } from "./sample-rows.js";
import type { SampleHouseholdFixture } from "./sample-rows.js";

/**
 * The marketing site's "Paying a mortgage" sample household. Sample data only, kept apart from the
 * engine's test personas so either can change without moving the other.
 *
 * GBP 35,000 PAYE in England with a 5% workplace pension (net pay), the same salary as the
 * renting sample (see `renter.ts` for why GBP 35,000). A modest home the owner estimates at
 * GBP 175,000 with a GBP 155,000 repayment mortgage: 155,000 / 35,000 = 4.4 times salary, within
 * the usual 4.5 times lending limit, and loan to value 155,000 / 175,000 = 88.6%, as a few years
 * after a 10% deposit. The mortgage is 4.19% fixed until 30 September 2028, GBP 800 a month.
 *
 * Net worth, default basis (home and mortgage count): 5,000 cash + 21,000 pension + 175,000 home
 * - 155,000 mortgage - 1,200 card - 4,800 loan = GBP 40,000, the same as the renting sample.
 *
 * Tax year: the previews build the picture with no tax year given, so the engine uses the current
 * one by the clock. The figures below are for 2026/27, and 2027/28 gives the same (personal
 * allowance, basic rate band and National Insurance thresholds frozen). The budget's take-home
 * row is the engine's figure for this profile: 35,000 - 1,750
 * pension (5%) - 4,136 income tax ((33,250 - 12,570) x 20%) - 1,794.40 National Insurance
 * ((35,000 - 12,570) x 8%) = 27,319.60 a year, 2,277 a month. Outgoings 800 + 280 + 300 + 150 +
 * 250 + 190 = 1,970, so 307 is left over. Card and loan payments (40 + 150 = 190) are an
 * essential row, as the app models debt payments.
 */
export const sampleHomeowner: SampleHouseholdFixture = {
  netWorthBasis: DEFAULT_NET_WORTH_BASIS,
  profile: {
    annualSalary: 35_000,
    employmentType: "employed",
    taxRegion: "ENGLAND",
    studentLoanPlans: [],
    pensionPercent: 5,
    isSalarySacrifice: false,
    housingStatus: "mortgage",
    monthlyHousingCost: 800,
  },
  accounts: [
    {
      id: "sample-homeowner-cash",
      name: "Cash and emergency savings",
      type: "Saving",
      balance: 5000,
      interestRate: 3.5,
    },
    {
      id: "sample-homeowner-pension",
      name: "Workplace and personal pension",
      type: "Pension",
      balance: 21_000,
    },
    {
      id: "sample-homeowner-home",
      name: "Home (your estimate)",
      type: "Property",
      balance: 175_000,
    },
    {
      id: "sample-homeowner-mortgage",
      name: "Residential Mortgage",
      type: "Mortgage",
      balance: 155_000,
      interestRate: 4.19,
      fixedRateEndDate: "2028-09-30",
    },
    {
      id: "sample-homeowner-card",
      name: "Credit card",
      type: "Credit Card",
      balance: 1200,
      interestRate: 22.9,
      monthlyContribution: 40,
    },
    {
      id: "sample-homeowner-loan",
      name: "Personal loan",
      type: "Loan",
      balance: 4800,
      interestRate: 6.9,
      monthlyContribution: 150,
    },
  ],
  details: [],
  budget: [
    monthlyBudgetRow("sample-homeowner-b1", "income", "Salary (net)", 2277, { isIncome: true }),
    monthlyBudgetRow("sample-homeowner-b2", "housing", "Mortgage payment", 800, {
      isEssential: true,
    }),
    monthlyBudgetRow("sample-homeowner-b3", "bills", "Council tax and energy", 280, {
      isEssential: true,
    }),
    monthlyBudgetRow("sample-homeowner-b4", "food", "Groceries", 300, { isEssential: true }),
    monthlyBudgetRow("sample-homeowner-b5", "savings", "Cash saving", 150),
    monthlyBudgetRow("sample-homeowner-b6", "leisure", "Going out", 250),
    monthlyBudgetRow("sample-homeowner-b7", "debt", "Card and loan payments", 190, {
      isEssential: true,
    }),
  ],
  taxRecords: [],
};
