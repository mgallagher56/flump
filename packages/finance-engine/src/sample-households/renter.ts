import { DEFAULT_NET_WORTH_BASIS } from "../net-worth-basis.js";
import { budgetEntry } from "../picture/__fixtures__/builders.js";
import type { PersonaFixture } from "../picture/__fixtures__/types.js";

/**
 * The marketing site's "Renting" sample household. Sample data only, kept apart from the engine's
 * test personas so either can change without moving the other.
 *
 * GBP 35,000 PAYE in England with a 5% workplace pension (net pay). GBP 35,000 is a typical UK
 * full-time salary: the ONS Annual Survey of Hours and Earnings put median gross annual pay for
 * full-time employees at about GBP 37,400 in April 2024 and GBP 39,000 in April 2025, and a
 * worker in their late twenties or thirties outside London earns a little below the median. Both
 * sample households earn the same, so the toggle compares housing, not pay.
 *
 * A Plan 2 student loan of GBP 38,000. Under the default net worth basis a student loan does not
 * count, so it is shown on its own and left out of net worth.
 *
 * Net worth, default basis: 1,500 current account + 8,500 cash ISA + 31,000 pension - 1,000
 * credit card = GBP 40,000, the same as the mortgage sample.
 *
 * The budget's take-home row is the engine's figure for this profile in 2026/27: 35,000 - 1,750
 * pension (5%) - 4,136 income tax ((33,250 - 12,570) x 20%) - 1,794.40 National Insurance
 * ((35,000 - 12,570) x 8%) - 505.35 student loan ((35,000 - 29,385) x 9%) = 26,814.25 a year,
 * 2,235 a month. Outgoings 850 + 260 + 280 + 200 + 300 + 40 = 1,930, so 305 is left over.
 */
export const sampleRenter: PersonaFixture = {
  netWorthBasis: DEFAULT_NET_WORTH_BASIS,
  profile: {
    annualSalary: 35_000,
    employmentType: "employed",
    taxRegion: "ENGLAND",
    studentLoanPlans: ["PLAN_2"],
    pensionPercent: 5,
    isSalarySacrifice: false,
    housingStatus: "renting",
    monthlyHousingCost: 850,
  },
  accounts: [
    { id: "sample-renter-current", name: "Current account", type: "Current", balance: 1500 },
    {
      id: "sample-renter-cash-isa",
      name: "Cash ISA",
      type: "Saving",
      balance: 8500,
      interestRate: 4.1,
    },
    {
      id: "sample-renter-pension",
      name: "Workplace pension",
      type: "Pension",
      balance: 31_000,
    },
    {
      id: "sample-renter-card",
      name: "Credit card",
      type: "Credit Card",
      balance: 1000,
      interestRate: 22.9,
      monthlyContribution: 40,
    },
    {
      id: "sample-renter-student-loan",
      name: "Student loan",
      type: "Student Loan",
      balance: 38_000,
    },
  ],
  details: [],
  budget: [
    budgetEntry("sample-renter-b1", "income", "Salary (net)", 2235, { isIncome: true }),
    budgetEntry("sample-renter-b2", "housing", "Rent", 850, { isEssential: true }),
    budgetEntry("sample-renter-b3", "bills", "Council tax, energy and broadband", 260, {
      isEssential: true,
    }),
    budgetEntry("sample-renter-b4", "food", "Groceries", 280, { isEssential: true }),
    budgetEntry("sample-renter-b5", "savings", "ISA saving", 200),
    budgetEntry("sample-renter-b6", "leisure", "Going out", 300),
    budgetEntry("sample-renter-b7", "debt", "Card payment", 40, { isEssential: true }),
  ],
  taxRecords: [],
};
