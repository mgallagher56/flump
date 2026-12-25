import { getUkCalendarDate } from "../uk-tax-year-calendar.js";
import { homeChartDataInFull } from "./worked-out.js";
import type { EveryHomeChartRow, HomeChartData } from "./worked-out.js";

/** How far each month is from the first balance to today's. */
const PACE = [0, 0.07, 0.15, 0.13, 0.26, 0.35, 0.44, 0.5, 0.58, 0.69, 0.77, 0.9, 1];

/** A balance for each month from December 2025 to December 2026. */
const monthly = (accountId: string, first: number, last: number) =>
  PACE.map((share, i) => ({
    accountId,
    year: 2025 + Math.floor((11 + i) / 12),
    month: ((11 + i) % 12) + 1,
    value: Math.round(first + (last - first) * share),
  }));

const DAY = 86_400_000;
const FIRST_DAY = Date.UTC(2026, 9, 1);
const SAVED = { createdAt: "2026-09-01T09:00:00Z", updatedAt: "2026-09-01T09:00:00Z" };
const DAILY_HOURS = [2, 3, 4, 5, 7.5];

const ROWS: EveryHomeChartRow = {
  now: new Date("2026-12-24T12:00:00Z"),
  checkedIn: true,
  profile: {
    country: "GB",
    annualSalary: 38_400,
    employmentType: "employed",
    taxRegion: "ENGLAND",
    pensionPercent: 5,
    isSalarySacrifice: false,
    studentLoanPlans: [],
    birthYear: 1990,
    pensionEmployerPercent: 5,
  },
  accounts: [
    { id: "home", name: "Home", type: "Property", balance: 240_000 },
    {
      id: "mortgage",
      name: "Mortgage",
      type: "Mortgage",
      balance: 148_200,
      fixedRateEndDate: "2028-06-30",
      interestRate: 4.4,
      termMonths: 276,
    },
    {
      id: "isa",
      name: "Stocks and shares ISA",
      type: "Investment",
      balance: 8200,
      monthlyContribution: 150,
    },
    { id: "saver", name: "Easy access savings", type: "Saving", balance: 4280 },
    { id: "current", name: "Current account", type: "Current", balance: 1640 },
    {
      id: "card",
      name: "Credit card",
      type: "Credit Card",
      balance: 1850,
      promoZeroPercentUntil: "2027-03-15",
      interestRate: 0,
      monthlyContribution: 75,
    },
    {
      id: "loan",
      name: "Car loan",
      type: "Loan",
      balance: 4600,
      interestRate: 6.9,
      monthlyContribution: 160,
    },
  ],
  accountDetails: [
    ...monthly("home", 234_000, 240_000),
    ...monthly("mortgage", 151_421, 148_200),
    ...monthly("isa", 5900, 8200),
    ...monthly("saver", 4000, 4280),
    ...monthly("current", 2020, 1640),
    ...monthly("card", 1020, 1850),
    ...monthly("loan", 6400, 4600),
  ],
  budgetEntries: [
    { id: "pay", category: "income", name: "Pay", amount: 2469, isIncome: true },
    {
      id: "lodger",
      category: "income",
      name: "Lodger",
      amount: 300,
      isIncome: true,
      startMonth: "2027-03",
    },
    { id: "rent", category: "housing", name: "Mortgage payment", amount: 812 },
    { id: "repayments", category: "debt", name: "Loan and card", amount: 235 },
    { id: "phone", category: "bills", name: "Phone contract", amount: 40, endMonth: "2027-06" },
    { id: "energy", category: "bills", name: "Energy", amount: 300 },
    { id: "food", category: "expenses", name: "Food", amount: 480 },
    // £2,160 a year, so £180 a month.
    {
      id: "insurance",
      category: "other",
      name: "Car insurance",
      amount: 640,
      frequency: "annual",
      dueMonths: [3],
    },
    {
      id: "holiday",
      category: "other",
      name: "Summer holiday",
      amount: 1520,
      frequency: "annual",
      dueMonths: [7],
    },
    { id: "saving", category: "savings", name: "Saving", amount: 250 },
    { id: "nursery", category: "expenses", name: "Nursery", amount: 160, startMonth: "2027-04" },
  ],
  goals: [
    { id: "car", accountId: "saver", targetAmount: 6000, label: "Car" },
    { id: "holiday", accountId: "saver", targetAmount: 1500, label: "Holiday" },
    { id: "boiler", accountId: "saver", targetAmount: 1700, label: "New boiler" },
    { id: "deposit", accountId: "isa", targetAmount: 12_000, label: "House deposit" },
  ],
  payHistory: [
    { id: "old", kind: "salary", amount: 36_000, startMonth: "2026-01", current: false, ...SAVED },
    { id: "new", kind: "salary", amount: 38_400, startMonth: "2026-09", current: true, ...SAVED },
  ],
  work: Array.from({ length: 40 }, (_, i) => {
    const hours = DAILY_HOURS[i % DAILY_HOURS.length] ?? 0;
    return {
      date: getUkCalendarDate(new Date(FIRST_DAY + (i * 2 + (i % 3)) * DAY)),
      hours,
      amount: hours * 30,
    };
  }),
  retirement: {
    plan: {
      retirementAge: 67,
      planToAge: 90,
      target: { kind: "typed", yearlyAmount: 32_000 },
      statePensionAge: 68,
      statePensionAnnualForecastGbp: 12_548,
    },
    parts: { countSpendingSteps: false, countFinalSalary: false, countLifetimeIsaBonus: false },
  },
  invoices: [
    ...[420, 0, 760, 540, 910, 0, 680, 1020, 640, 880, 730].map((total, i) => {
      const month = `2026-${String(i + 1).padStart(2, "0")}`;
      return {
        status: "paid" as const,
        issueDate: `${month}-02`,
        paidDate: `${month}-20`,
        subtotal: total,
        total,
      };
    }),
    { status: "issued", issueDate: "2026-11-28", subtotal: 380, total: 380 },
    { status: "issued", issueDate: "2026-12-12", subtotal: 800, total: 800 },
  ],
  closed: [],
};

/** One made-up household with something for every Home chart: the example on the Plus page, and tests. */
export const exampleHomeCharts = (rows: Partial<EveryHomeChartRow> = {}): HomeChartData =>
  homeChartDataInFull({ ...ROWS, ...rows });
