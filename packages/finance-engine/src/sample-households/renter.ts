import { NET_WORTH_BASIS_WITH_PENSION } from "../net-worth-basis.js";
import { monthlyBudgetRow } from "./sample-rows.js";
import type { SampleHouseholdFixture } from "./sample-rows.js";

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
 * No student loan: the renting sample must not look worse off than the mortgage sample (owner,
 * 16 December 2026), so the two differ in housing alone. Net worth, sample basis (pension
 * counts): 1,500 current
 * account + 8,500 cash ISA + 31,000 pension - 1,000 credit card = GBP 40,000, the same as the
 * mortgage sample.
 *
 * Tax year: the previews build the picture with no tax year given, so the engine uses the current
 * one by the clock. The figures below are for 2026/27, and 2027/28 gives the same (personal
 * allowance, basic rate band and National Insurance thresholds frozen). The budget's take-home
 * row is the engine's figure for this profile: 35,000 - 1,750 pension (5%) - 4,136 income tax
 * ((33,250 - 12,570) x 20%) - 1,794.40 National Insurance ((35,000 - 12,570) x 8%) = 27,319.60 a
 * year, 2,276.63 a month, 2,277, the same as the mortgage sample. Outgoings 850 + 260 + 280 + 200
 * + 300 + 40 = 1,930, so 347 is left over.
 */
export const sampleRenter: SampleHouseholdFixture = {
  // The samples count the pension (owner, 16 December 2026: same net worth, different accounts),
  // which the app leaves out by default since 19 December 2026.
  netWorthBasis: NET_WORTH_BASIS_WITH_PENSION,
  profile: {
    annualSalary: 35_000,
    employmentType: "employed",
    taxRegion: "ENGLAND",
    studentLoanPlans: [],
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
  ],
  details: [],
  budget: [
    monthlyBudgetRow("income", "Salary (net)", 2277),
    monthlyBudgetRow("housing", "Rent", 850),
    monthlyBudgetRow("bills", "Council tax, energy and broadband", 260),
    monthlyBudgetRow("food", "Groceries", 280),
    monthlyBudgetRow("savings", "ISA saving", 200),
    monthlyBudgetRow("leisure", "Going out", 300),
    monthlyBudgetRow("debt", "Card payment", 40),
  ],
  taxRecords: [],
};
