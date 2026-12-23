// @vitest-environment node

import fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";
import type { BudgetEntryItem } from "./ai-context-pack.js";
import { selectDebtPage } from "./debt-page.js";
import { buildDebtMinimumsWorking } from "./debt-payoff.js";
import { figureWorkingMismatch, formatFigureWorking, sumWorkingParts } from "./figure-working.js";
import type { FigureWorking, FormattedFigureWorking } from "./figure-working.js";
import { homeStripBudget, selectHomeStrip, selectHomeStripFromRows } from "./home-strip.js";
import { buildMortgageBalanceWorking } from "./mortgage.js";
import { buildFinancialPicture } from "./picture/build.js";
import { isFigureKnown } from "./picture/figure.js";
import { selectBudgetTotals } from "./picture/selectors/budget-totals.js";
import { selectDebtSummary } from "./picture/selectors/debt-summary.js";
import { selectEstimatedTaxDue } from "./picture/selectors/estimated-tax-due.js";
import { selectIsaAllowanceDetails } from "./picture/selectors/isa-allowance-used.js";
import { selectMonthsOfCover } from "./picture/selectors/months-of-cover.js";
import {
  buildConsumerDebtWorking,
  selectDebtTotals,
  selectNetWorth,
} from "./picture/selectors/portfolio-totals.js";
import { selectSafeToSpend } from "./picture/selectors/safe-to-spend.js";
import { selectSavingsTotals } from "./picture/selectors/savings-totals.js";
import { selectTakeHome } from "./picture/selectors/take-home.js";
import { PortfolioSnapshot } from "./portfolio.js";
import { selectRecordedMonthComparison } from "./recorded-month-comparison.js";
import {
  estimateSavingsInterestNext12Months,
  totalMonthlySavingWithWorking,
} from "./savings-interest.js";
import {
  buildPensionRateShareWorking,
  selectPensionMonthlyGoingIn,
  selectPensionPotsTotal,
  selectPensionRateShare,
} from "./workplace-pension.js";

/**
 * Room for a busy machine. The Pay sweep and the budget property test took 14 to 17 seconds each
 * on a CI runner (run 47247434731) before `expectSame`; on a laptop they now take
 * about a third of the time they did.
 */
const SWEEP_TIMEOUT_MS = 60_000;

/** A monthly budget row that is not income and not essential, in everyday spending. */
function budgetRow(
  id: string,
  amount: number,
  over: Partial<BudgetEntryItem> = {},
): BudgetEntryItem {
  return {
    id,
    name: id,
    amount,
    frequency: "monthly",
    isIncome: false,
    isEssential: false,
    category: "expenses",
    ...over,
  };
}

/** The working, or a failure at the lookup when it is missing. */
function defined(working: FigureWorking | null | undefined): FigureWorking {
  if (!working) {
    throw new Error("Expected a working");
  }
  return working;
}

/** The stored-row fields of a tax record, which the Self Assessment estimate never reads. */
const STORED_TAX_ROW = {
  userId: "u1",
  receiptFilename: null,
  receiptMimeType: null,
  createdAt: "2026-06-01",
  updatedAt: "2026-06-01",
};

function parsePounds(token: string): number {
  const negative = token.startsWith("\u2212") || token.startsWith("-");
  const clean = token.replace(/^[+\u2212-]?£/, "").replaceAll(",", "");
  return (negative ? -1 : 1) * Number(clean);
}

/**
 * The same check as `expect(actual).toBe(expected)`, building the assertion only on a mismatch.
 * The two sweeps below check hundreds of thousands of values, and most of their time went on
 * building assertions that passed (profiled 23 December 2026).
 */
function expectSame(actual: unknown, expected: unknown, what: string): void {
  if (!Object.is(actual, expected)) {
    expect(actual, what).toBe(expected);
  }
}

/** An em dash, an en dash, "!", "&", or a hyphen used as a minus before an amount. */
const UNCLEAN_COPY = /[\u2014\u2013!&]|-\s*£/;

function assertCleanCopy(text: string): void {
  expectSame(UNCLEAN_COPY.exec(text)?.[0], undefined, `Unclean copy in: ${text}`);
}

interface DisplayedSumEquation {
  lhsSum: number;
  rhsTotal: number;
}

function parseDisplayedSumEquation(text: string): DisplayedSumEquation {
  const eqIdx = text.indexOf(" = ");
  expectSame(eqIdx > 0, true, `No sum shown in: ${text}`);
  const lhs = text.slice(0, eqIdx);
  const rhsMatch = /^([+\u2212]?£[\d,]+(?:\.\d{2})?)/.exec(text.slice(eqIdx + 3));
  expectSame(rhsMatch === null, false, `No total shown in: ${text}`);
  const rhsTotal = parsePounds(rhsMatch?.[1] ?? "0");

  const firstMatch = /^([+\u2212]?£[\d,]+(?:\.\d{2})?)/.exec(lhs);
  expectSame(firstMatch === null, false, `No first part shown in: ${text}`);
  const terms: Array<number> = [parsePounds(firstMatch?.[1] ?? "0")];
  const rest = lhs.slice((firstMatch?.[0] ?? "").length);
  for (const m of rest.matchAll(/ ([+\u2212]) ([+\u2212]?£[\d,]+(?:\.\d{2})?)/g)) {
    const val = parsePounds(m[2] ?? "0");
    terms.push(m[1] === "\u2212" ? -val : val);
  }
  const lhsSum = Math.round(terms.reduce((a, b) => a + b, 0) * 100) / 100;
  return { lhsSum, rhsTotal };
}

function expectSumMatches(
  w: FigureWorking | null | undefined,
  expectedFigure?: number,
): FormattedFigureWorking {
  if (!w) {
    throw new Error("Expected working to be defined");
  }
  if (w.kind !== "sum") {
    throw new Error(`Expected sum working, got ${w.kind}`);
  }
  const partsTotal = sumWorkingParts(w.parts);
  expectSame(
    Math.abs(partsTotal - w.total) < 0.015,
    true,
    `Parts add up to ${partsTotal}, not the total ${w.total}`,
  );
  const f = formatFigureWorking(w);
  assertCleanCopy(f.text);

  if (w.parts.length > 0) {
    const { lhsSum, rhsTotal } = parseDisplayedSumEquation(f.text);
    expectSame(Math.round(lhsSum * 100), Math.round(rhsTotal * 100), `Shown sum: ${f.text}`);
    if (expectedFigure !== undefined) {
      const expectedDisplayed = f.showPence
        ? Math.round(expectedFigure * 100) / 100
        : Math.round(Math.abs(expectedFigure)) * (expectedFigure < 0 ? -1 : 1) || 0;
      expectSame(rhsTotal, expectedDisplayed, `Shown total: ${f.text}`);
    }
  }
  return f;
}

function assertPayFormulaArithmetic(text: string, expectedMonthly: number): void {
  assertCleanCopy(text);
  const divided =
    /([+\u2212]?£[\d,]+(?:\.\d{2})?)(?: a year\)| a year| saved salary before tax) divided by 12 = ([+\u2212]?£[\d,]+(?:\.\d{2})?) a month\./.exec(
      text,
    );
  if (divided?.[1] && divided[2]) {
    const annual = parsePounds(divided[1]);
    const monthly = parsePounds(divided[2]);
    expectSame(Math.round(annual / 12), monthly, `A twelfth of the year: ${text}`);
    expectSame(monthly, expectedMonthly, `The month shown: ${text}`);
    return;
  }

  const rounded =
    /([+\u2212]?£[\d,]+(?:\.\d{2})?) a year\)? is ([+\u2212]?£[\d,]+(?:\.\d{2})?) a month ([+\u2212]) ([+\u2212]?£[\d,]+(?:\.\d{2})?) rounding = ([+\u2212]?£[\d,]+(?:\.\d{2})?) a month\./.exec(
      text,
    );
  if (!rounded?.[1] || !rounded[2] || !rounded[3] || !rounded[4] || !rounded[5]) {
    throw new Error(`Unexpected pay formula sentence: ${text}`);
  }
  const annual = parsePounds(rounded[1]);
  const directMonthly = parsePounds(rounded[2]);
  const op = rounded[3];
  const delta = parsePounds(rounded[4]);
  const finalMonthly = parsePounds(rounded[5]);
  expectSame(Math.round(annual / 12), directMonthly, `A twelfth of the year: ${text}`);
  expectSame(directMonthly + (op === "+" ? delta : -delta), finalMonthly, `Rounding: ${text}`);
  expectSame(finalMonthly, expectedMonthly, `The month shown: ${text}`);
}

describe("all FigureWorking builders beside real engine functions", () => {
  it("1-3. Accounts: net worth, total you own, total you owe", () => {
    // Own: Home (400,000 * 50% = 200,000) + Cash ISA (25,000) = 225,000
    // Owe: Mortgage (150,000 * 50% = 75,000) + Overdrawn current (500) = 75,500
    // Net worth = 225,000 - 75,500 = 149,500 (Student loan 18,000 left out)
    const snapshot = new PortfolioSnapshot(
      [
        {
          id: "home",
          name: "Home",
          type: "Property",
          balance: 400_000,
          ownership: "joint",
          sharePercent: 50,
        },
        { id: "isa", name: "Cash ISA", type: "Saving", balance: 25_000 },
        {
          id: "mort",
          name: "Joint mortgage",
          type: "Mortgage",
          balance: -150_000,
          ownership: "joint",
          sharePercent: 50,
        },
        { id: "curr", name: "Current account", type: "Current", balance: -500 },
        { id: "sl", name: "Student loan", type: "Student Loan", balance: -18_000 },
      ],
      [],
    );
    const nw = selectNetWorth(snapshot, {
      countProperty: true,
      countStudentLoan: false,
      countPension: true,
    });
    expect(nw.netWorth).toBe(149_500);
    expect(nw.totalAssets).toBe(225_000);
    expect(nw.totalLiabilities).toBe(75_500);

    const nwFmt = expectSumMatches(nw.workings.netWorth, 149_500);
    expect(nwFmt.text).toBe(
      "£225,000 what you own \u2212 £75,500 what you owe = £149,500. Accounts you have chosen not to count (student loan) are left out.",
    );
    const ownFmt = expectSumMatches(nw.workings.totalAssets, 225_000);
    expect(ownFmt.text).toBe(
      "£200,000 Home + £25,000 Cash ISA = £225,000 you own in total. Joint accounts count your share only.",
    );
    const oweFmt = expectSumMatches(nw.workings.totalLiabilities, 75_500);
    expect(oweFmt.text).toBe(
      "£75,000 Joint mortgage + £500 Current account (overdrawn) = £75,500 you owe in total. Accounts you have chosen not to count (student loan) are left out. Joint accounts count your share only.",
    );
  });

  it("4. Net worth history: positive and negative earlier months keep exact signed subtraction", () => {
    // July: 50,000; August: carried (skipped); September: 53,200 -> 53,200 - 50,000 = +3,200
    const res = selectRecordedMonthComparison(
      [
        { month: "2026-07", netWorth: 50_000, allCarried: false },
        { month: "2026-08", netWorth: 50_000, allCarried: true },
        { month: "2026-09", netWorth: 53_200, allCarried: false },
      ],
      "2026-09",
      ["studentLoan"],
    );
    expect(res.comparison?.netWorthChange).toBe(3200);
    const f = expectSumMatches(res.comparison?.working, 3200);
    expect(f.text).toBe(
      "£53,200 in September 2026 \u2212 £50,000 in July 2026 = +£3,200. Months without a recorded check-in in between are skipped. Accounts you have chosen not to count (student loan) are left out.",
    );

    // October: -500; November: 1,000 -> 1,000 - (-500) = +1,500
    const negPrev = selectRecordedMonthComparison(
      [
        { month: "2026-10", netWorth: -500, allCarried: false },
        { month: "2026-11", netWorth: 1000, allCarried: false },
      ],
      "2026-11",
    );
    expect(negPrev.comparison?.netWorthChange).toBe(1500);
    const negFmt = expectSumMatches(negPrev.comparison?.working, 1500);
    // A month below zero is added back as an amount below zero, never "− −£500" (round 5).
    expect(negFmt.text).toBe(
      "£1,000 in November 2026 + £500 below zero in October 2026 = +£1,500.",
    );
    expect(negFmt.spoken).toBe(
      "£1,000 in November 2026 plus £500 below zero in October 2026 equals +£1,500.",
    );

    // Both negative: Oct -2,000, Nov -500 -> -500 - (-2,000) = +1,500
    const bothNeg = selectRecordedMonthComparison(
      [
        { month: "2026-10", netWorth: -2000, allCarried: false },
        { month: "2026-11", netWorth: -500, allCarried: false },
      ],
      "2026-11",
    );
    const bothNegFmt = expectSumMatches(bothNeg.comparison?.working, 1500);
    expect(bothNegFmt.text).toBe(
      "\u2212£500 in November 2026 + £2,000 below zero in October 2026 = +£1,500.",
    );
    expect(bothNegFmt.text).not.toMatch(/\u2212 \u2212/);
  });

  it("5-8. Budget: left over, short, safe to spend, money in, going out", () => {
    // Income: Take-home 4,000 + Freelance (weekly 100 * 52 / 12 = 433.3333) = 4,433.33
    // Essentials: Rent 1,200 + Bills 300 = 1,500; Discretionary: Dining 400; Savings: ISA 500
    // Going out = 1,500 + 400 + 500 = 2,400; Left over = 4,433.33 - 2,400 = 2,033.33
    // Safe to spend = 4,433.33 - 1,500 - 500 - 0 = 2,433.33
    const rows = [
      {
        id: "inc1",
        category: "income",
        name: "Take-home pay",
        amount: 4000,
        frequency: "monthly",
        isIncome: true,
        isEssential: false,
        ownership: "sole",
        sharePercent: null,
        linked: "take_home" as const,
      },
      {
        id: "inc2",
        category: "income",
        name: "Side work",
        amount: 100,
        frequency: "weekly",
        isIncome: true,
        isEssential: false,
        ownership: "sole",
        sharePercent: null,
      },
      {
        id: "rent",
        category: "housing",
        name: "Rent",
        amount: 1200,
        frequency: "monthly",
        isIncome: false,
        isEssential: true,
        ownership: "sole",
        sharePercent: null,
      },
      {
        id: "bills",
        category: "bills",
        name: "Energy",
        amount: 300,
        frequency: "monthly",
        isIncome: false,
        isEssential: true,
        ownership: "sole",
        sharePercent: null,
      },
      {
        id: "din",
        category: "expenses",
        name: "Dining",
        amount: 400,
        frequency: "monthly",
        isIncome: false,
        isEssential: false,
        ownership: "sole",
        sharePercent: null,
      },
      {
        id: "sav",
        category: "savings",
        name: "Regular ISA",
        amount: 500,
        frequency: "monthly",
        isIncome: false,
        isEssential: false,
        ownership: "sole",
        sharePercent: null,
      },
    ];
    const fig = selectBudgetTotals(rows);
    expect(isFigureKnown(fig)).toBe(true);
    if (!isFigureKnown(fig)) {
      return;
    }
    const v = fig.value;
    expect(v.surplus).toBe(2033.33);

    expectSumMatches(v.workings.surplus, 2033.33);
    expectSumMatches(v.workings.income, 4433.33);
    // Going out is spending only (owner answer 3B): 1,500 + 400 = 1,900. Saved: the ISA's 500.
    const goingOutFmt = expectSumMatches(v.workings.goingOut, 1900);
    expect(goingOutFmt.text).toBe(
      "£1,500 essential bills and debt + £400 other spending = £1,900 going out each month. The savings in your budget are shown on their own, as Saved.",
    );
    const savedFmt = expectSumMatches(v.workings.saved, 500);
    expect(savedFmt.text).toBe(
      "£500 Regular ISA = £500 saved each month. The savings in your budget. They count against what is left over.",
    );
    const outgoingsFmt = expectSumMatches(v.workings.outgoings, 1900);
    expect(outgoingsFmt.text).toBe(
      "£1,500 essential bills and debt + £400 other spending = £1,900 spending each month. Planned savings in your budget are not counted here.",
    );

    const snapshot = new PortfolioSnapshot([], []);
    const sts = selectSafeToSpend({ status: "unknown", missing: ["annualSalary"] }, rows, snapshot);
    expect(isFigureKnown(sts)).toBe(true);
    if (isFigureKnown(sts)) {
      expect(sts.value.monthly).toBe(2433.33);
      expectSumMatches(sts.value.working, 2433.33);
    }

    // Short case: 1,500 income - 1,900 going out = -400 (short by 400)
    const [incRow, , rentRow, billsRow, dinRow] = rows;
    if (!incRow || !rentRow || !billsRow || !dinRow) {
      throw new Error("Missing fixture rows");
    }
    const shortFig = selectBudgetTotals([
      { ...incRow, amount: 1500, linked: undefined },
      rentRow,
      billsRow,
      dinRow,
    ]);
    if (isFigureKnown(shortFig)) {
      // No savings rows, so no Saved figure: the notes do not name it.
      const shortAbs = expectSumMatches(shortFig.value.workings.shortfall, 400);
      expect(shortAbs.text).toBe(
        "£1,900 going out \u2212 £1,500 money in = £400 short each month. Money in is your income after tax. Going out is the bills and spending in your budget.",
      );
      const shortSigned = expectSumMatches(shortFig.value.workings.surplus, -400);
      expect(shortSigned.text).toBe(
        "£1,500 money in \u2212 £1,900 going out = \u2212£400 each month. Money in is your income after tax. Going out is the bills and spending in your budget.",
      );
    }
  });

  it("9-11. Budget: breathing room months, savings liquidCash, monthly essentials", () => {
    // To draw on: Current 3,000 + Saving 6,000 + Investment 3,000 = 12,000 (Pension 10,000 left out)
    // Essentials: Rent 1,200 + debt account minimum 150 + essential savings 150 = 1,500
    // Months = 12,000 / 1,500 = 8.0 months ("about 8 months")
    const snapshot = new PortfolioSnapshot(
      [
        { id: "c1", name: "Main current", type: "Current", balance: 3000 },
        { id: "s1", name: "Emergency fund", type: "Saving", balance: 6000 },
        { id: "inv1", name: "Stocks", type: "Investment", balance: 3000 },
        { id: "pen1", name: "Pension", type: "Pension", balance: 10_000 },
        { id: "cc1", name: "Card", type: "Credit Card", balance: -2000, monthlyContribution: 150 },
      ],
      [],
    );
    const budgetRows = [
      {
        id: "rent",
        category: "housing",
        name: "Rent",
        amount: 1200,
        frequency: "monthly",
        isIncome: false,
        isEssential: true,
        ownership: "sole",
        sharePercent: null,
      },
      {
        id: "esav",
        category: "savings",
        name: "Rainy day",
        amount: 150,
        frequency: "monthly",
        isIncome: false,
        isEssential: true,
        ownership: "sole",
        sharePercent: null,
      },
    ];
    const moc = selectMonthsOfCover(budgetRows, snapshot);
    expect(isFigureKnown(moc)).toBe(true);
    if (!isFigureKnown(moc)) {
      return;
    }
    expect(moc.value.months).toBe(8);
    expect(moc.value.liquidCash).toBe(12_000);
    expect(moc.value.monthlyEssentials).toBe(1500);

    const monthsFmt = formatFigureWorking(moc.value.workings.months);
    expect(monthsFmt.text).toBe(
      "£12,000 money to draw on divided by £1,500 essential spending a month = about 8 months. Current, savings and investment accounts count at your share. Pensions and overdrawn accounts are left out.",
    );
    const cashFmt = expectSumMatches(moc.value.workings.liquidCash, 12_000);
    expect(cashFmt.buttonLabel).toBe("How money to draw on is worked out");
    expect(cashFmt.text).toBe(
      "£3,000 Main current + £6,000 Emergency fund + £3,000 Stocks = £12,000 to draw on. Current, savings and investment accounts count at your share. Pensions and overdrawn accounts are left out.",
    );
    const essFmt = expectSumMatches(moc.value.workings.monthlyEssentials, 1500);
    expect(essFmt.text).toBe(
      "£1,200 essential bills + £150 debt minimum payments + £150 essential savings = £1,500 in essential spending each month.",
    );
  });

  it("12-15. Pay (TAX/RATE): hand-worked cases including rounding and pension relief-at-source", () => {
    // Case A: £60,000 salary, 5% net-pay pension, Plan 2, 2026/27 England
    // Gross/mo: 60,000 / 12 = 5,000
    // Pension 5% = 3,000/yr = 250/mo
    // Adjusted net income = 57,000; PA = 12,570; taxable = 44,430
    // Income Tax: 37,700 * 20% = 7,540 + (44,430 - 37,700) * 40% = 2,692 -> 10,232/yr -> 853/mo (10232/12 = 852.67)
    // NI: (50,270 - 12,570) * 8% = 3,016 + (60,000 - 50,270) * 2% = 194.60 -> 3,210.60/yr -> 268/mo (3210.60/12 = 267.55)
    // Plan 2 (threshold 29,385): (60,000 - 29,385) * 9% = 2,755.35/yr -> 230/mo (2755.35/12 = 229.61)
    // Yearly take-home = 60,000 - 10,232 - 3,210.60 - 3,000 - 2,755.35 = 40,802.05 -> 40,802 / 12 = 3,400/mo
    // Derived: 5000 - 853 - 268 - 250 - 230 = 3399 -> difference -1 onto largest deduction (incomeTax: 853 - 1 = 852)
    const th60 = selectTakeHome(
      {
        annualSalary: 60_000,
        employmentType: "employed",
        pensionPercent: 5,
        isSalarySacrifice: false,
        pensionMethod: "net-pay",
        taxRegion: "ENGLAND",
        studentLoanPlans: ["PLAN_2"],
        monthlyTakeHome: null,
      },
      { taxYear: "2026/27" },
    );
    expect(isFigureKnown(th60)).toBe(true);
    if (!isFigureKnown(th60) || th60.value.basis !== "worked-out") {
      return;
    }
    expect(th60.value.monthlyParts).toEqual({
      incomeTax: 852,
      nationalInsurance: 268,
      pension: 250,
      studentLoan: 230,
      takeHome: 3400,
    });
    // F1: the engine moved −£1 onto Income Tax (852.67 would round to 853). Every sum that
    // contains it says so, in the same words as the Income Tax line.
    const movedTax =
      "Income Tax of £10,232 a year is £853 a month \u2212 £1 rounding = £852 a month. Rounded so the monthly parts add up to pay before tax.";
    expect(expectSumMatches(th60.value.workings.takeHome, 3400).text).toBe(
      `£5,000 pay before tax \u2212 £1,120 tax and National Insurance \u2212 £480 pension and student loan = £3,400 take-home pay a month. At 2026/27 UK rates. ${movedTax}`,
    );
    expect(formatFigureWorking(th60.value.workings.payBeforeTax).text).toBe(
      "£60,000 saved salary before tax divided by 12 = £5,000 a month.",
    );
    expect(expectSumMatches(th60.value.workings.secondCard, 1120).text).toBe(
      `£852 Income Tax + £268 National Insurance = £1,120 a month. At 2026/27 UK rates. ${movedTax}`,
    );
    expect(expectSumMatches(th60.value.workings.thirdCard, 480).text).toBe(
      "£250 pension + £230 student loan = £480 a month. At 2026/27 UK rates.",
    );

    // Case B: £40,068 salary, 0% pension, no loan -> Income Tax 5,500/yr (5500/12 = 458.33), +£1 rounding moved onto Income Tax = £459
    // Taxable: 40,068 - 12,570 = 27,498 -> 20% = 5,499.60 -> rounded yearly 5,500
    // NI: 27,498 * 8% = 2,199.84 -> 183/mo
    // Yearly take-home: 40,068 - 5,499.60 - 2,199.84 = 32,368.56 -> 32,369 / 12 = 2,697/mo
    // Monthly gross: 40,068 / 12 = 3,339 -> derived = 3,339 - 458 - 183 = 2,698 -> diff +1 onto Income Tax -> 459
    const th40068 = selectTakeHome(
      {
        annualSalary: 40_068,
        employmentType: "employed",
        pensionPercent: 0,
        isSalarySacrifice: false,
        taxRegion: "ENGLAND",
        studentLoanPlans: [],
        monthlyTakeHome: null,
      },
      { taxYear: "2026/27" },
    );
    expect(isFigureKnown(th40068)).toBe(true);
    if (isFigureKnown(th40068) && th40068.value.basis === "worked-out") {
      expect(th40068.value.monthlyParts.incomeTax).toBe(459);
      const second = formatFigureWorking(th40068.value.workings.secondCard);
      expect(second.text).toBe(
        "Income Tax of £5,500 a year is £458 a month + £1 rounding = £459 a month. At 2026/27 UK rates. Rounded so the monthly parts add up to pay before tax.",
      );
      assertPayFormulaArithmetic(second.text, 459);
      const third = formatFigureWorking(th40068.value.workings.thirdCard);
      expect(third.text).toBe(
        "National Insurance of £2,200 a year divided by 12 = £183 a month. At 2026/27 UK rates.",
      );
      assertPayFormulaArithmetic(third.text, 183);
    }

    // Case C: £13,037 salary, 0% pension, no loan -> Income Tax 93.40/yr (93/12 = 7.75 -> 8), -£1 rounding moved onto Income Tax = £7
    // Taxable: 13,037 - 12,570 = 467 -> 20% = 93.40; NI: 467 * 8% = 37.36 -> 3/mo
    // Gross/mo: 13,037 / 12 = 1,086.42 -> 1,086; Take-home: 12,906.24 -> 12,906 / 12 = 1,076
    // Derived: 1,086 - 8 - 3 = 1,075 -> diff -1 onto Income Tax -> 7
    const th13037 = selectTakeHome(
      {
        annualSalary: 13_037,
        employmentType: "employed",
        pensionPercent: 0,
        isSalarySacrifice: false,
        taxRegion: "ENGLAND",
        studentLoanPlans: [],
        monthlyTakeHome: null,
      },
      { taxYear: "2026/27" },
    );
    expect(isFigureKnown(th13037)).toBe(true);
    if (isFigureKnown(th13037) && th13037.value.basis === "worked-out") {
      expect(th13037.value.monthlyParts.incomeTax).toBe(7);
      const second = formatFigureWorking(th13037.value.workings.secondCard);
      expect(second.text).toBe(
        "Income Tax of £93 a year is £8 a month \u2212 £1 rounding = £7 a month. At 2026/27 UK rates. Rounded so the monthly parts add up to pay before tax.",
      );
      assertPayFormulaArithmetic(second.text, 7);
    }

    // F7: self-employed, no pension or loan. The hero names Class 4 National Insurance, as its
    // card does. Profit £30,000: Income Tax (30,000 − 12,570) × 20% = 3,486, £291 a month (290.5);
    // Class 4 (30,000 − 12,570) × 6% = 1,045.80, £87 a month (87.15). 2,500 − 291 − 87 = 2,122.
    const thSelf = selectTakeHome(
      {
        annualSalary: 30_000,
        employmentType: "self-employed",
        pensionPercent: 0,
        isSalarySacrifice: null,
        taxRegion: "ENGLAND",
        studentLoanPlans: [],
        monthlyTakeHome: null,
      },
      { taxYear: "2026/27" },
    );
    if (!isFigureKnown(thSelf) || thSelf.value.basis !== "worked-out") {
      throw new Error("expected a worked-out take-home");
    }
    expect(expectSumMatches(thSelf.value.workings.takeHome, 2122).text).toBe(
      "£2,500 pay before tax \u2212 £291 Income Tax \u2212 £87 Class 4 National Insurance = £2,122 take-home pay a month. At 2026/27 UK rates.",
    );
    expect(formatFigureWorking(thSelf.value.workings.thirdCard).text).toContain(
      "Class 4 National Insurance of £1,046 a year",
    );

    // Case D: £60,000, 5% relief-at-source, no student loan -> net deduction is £2,400/yr = £200/mo
    const thRas = selectTakeHome(
      {
        annualSalary: 60_000,
        employmentType: "employed",
        pensionPercent: 5,
        isSalarySacrifice: false,
        pensionMethod: "relief-at-source",
        taxRegion: "ENGLAND",
        studentLoanPlans: [],
        monthlyTakeHome: null,
      },
      { taxYear: "2026/27" },
    );
    expect(isFigureKnown(thRas)).toBe(true);
    if (isFigureKnown(thRas) && thRas.value.basis === "worked-out") {
      const third = formatFigureWorking(thRas.value.workings.thirdCard);
      expect(third.text).toBe(
        "Your 5% pension contribution after basic-rate tax relief (£2,400 a year) divided by 12 = £200 a month. Basic-rate tax relief is added into your pension separately.",
      );
      assertPayFormulaArithmetic(third.text, 200);
    }

    // Case E: £60,000, 5% net-pay, no student loan -> before-tax deduction £3,000/yr = £250/mo
    const thNetPay = selectTakeHome(
      {
        annualSalary: 60_000,
        employmentType: "employed",
        pensionPercent: 5,
        isSalarySacrifice: false,
        pensionMethod: "net-pay",
        taxRegion: "ENGLAND",
        studentLoanPlans: [],
        monthlyTakeHome: null,
      },
      { taxYear: "2026/27" },
    );
    expect(isFigureKnown(thNetPay)).toBe(true);
    if (isFigureKnown(thNetPay) && thNetPay.value.basis === "worked-out") {
      const third = formatFigureWorking(thNetPay.value.workings.thirdCard);
      expect(third.text).toBe(
        "Your 5% pension contribution before tax (£3,000 a year) divided by 12 = £250 a month.",
      );
      assertPayFormulaArithmetic(third.text, 250);
    }

    // Case F: self-employed £30,000 profit, 5% pension. The words hold for someone with no
    // employer: no "employee" (round 5).
    const thSelfPension = selectTakeHome(
      {
        annualSalary: 30_000,
        employmentType: "self-employed",
        pensionPercent: 5,
        isSalarySacrifice: false,
        pensionMethod: null,
        taxRegion: "ENGLAND",
        studentLoanPlans: [],
        monthlyTakeHome: null,
      },
      { taxYear: "2026/27" },
    );
    if (!isFigureKnown(thSelfPension) || thSelfPension.value.basis !== "worked-out") {
      throw new Error("expected a worked-out take-home");
    }
    const selfThird = formatFigureWorking(thSelfPension.value.workings.thirdCard);
    expect(selfThird.text).toBe(
      "Your 5% pension contribution before tax (£1,500 a year) divided by 12 = £125 a month.",
    );
    expect(selfThird.text).not.toMatch(/employee/i);
  });

  it(
    "Pay sweep £13,000 to £150,000: every sentence reproduces its shown result and monthly part",
    () => {
      const configs: Array<{
        pensionPercent: number;
        pensionMethod?: "net-pay" | "relief-at-source" | "salary-sacrifice";
        isSalarySacrifice: boolean;
        studentLoanPlans: Array<string>;
        taxRegion: "ENGLAND" | "SCOTLAND";
        employmentType: "employed" | "self-employed";
      }> = [
        {
          pensionPercent: 0,
          isSalarySacrifice: false,
          studentLoanPlans: [],
          taxRegion: "ENGLAND",
          employmentType: "employed",
        },
        {
          pensionPercent: 5,
          pensionMethod: "net-pay",
          isSalarySacrifice: false,
          studentLoanPlans: [],
          taxRegion: "ENGLAND",
          employmentType: "employed",
        },
        {
          pensionPercent: 5,
          pensionMethod: "relief-at-source",
          isSalarySacrifice: false,
          studentLoanPlans: [],
          taxRegion: "ENGLAND",
          employmentType: "employed",
        },
        {
          pensionPercent: 5,
          pensionMethod: "net-pay",
          isSalarySacrifice: false,
          studentLoanPlans: ["PLAN_2"],
          taxRegion: "ENGLAND",
          employmentType: "employed",
        },
        {
          pensionPercent: 0,
          isSalarySacrifice: false,
          studentLoanPlans: ["PLAN_2"],
          taxRegion: "SCOTLAND",
          employmentType: "employed",
        },
        {
          pensionPercent: 0,
          isSalarySacrifice: false,
          studentLoanPlans: [],
          taxRegion: "ENGLAND",
          employmentType: "self-employed",
        },
      ];

      const salaries = new Set<number>([13_037, 40_068]);
      for (let s = 13_000; s <= 150_000; s += 137) {
        salaries.add(s);
      }

      for (const cfg of configs) {
        for (const annualSalary of salaries) {
          const res = selectTakeHome(
            {
              annualSalary,
              employmentType: cfg.employmentType,
              pensionPercent: cfg.pensionPercent,
              isSalarySacrifice: cfg.isSalarySacrifice,
              pensionMethod: cfg.pensionMethod,
              taxRegion: cfg.taxRegion,
              studentLoanPlans: cfg.studentLoanPlans,
              monthlyTakeHome: null,
            },
            { taxYear: "2026/27" },
          );
          expectSame(isFigureKnown(res), true, `Take-home for £${annualSalary}`);
          if (!isFigureKnown(res) || res.value.basis !== "worked-out") {
            continue;
          }

          const { monthlyParts: parts, workings } = res.value;
          expectSumMatches(workings.takeHome, parts.takeHome);
          assertPayFormulaArithmetic(
            formatFigureWorking(workings.payBeforeTax).text,
            Math.round(annualSalary / 12),
          );

          const pensionAndLoan = parts.pension + parts.studentLoan;
          if (pensionAndLoan > 0) {
            expectSumMatches(workings.secondCard, parts.incomeTax + parts.nationalInsurance);
          } else {
            assertPayFormulaArithmetic(
              formatFigureWorking(workings.secondCard).text,
              parts.incomeTax,
            );
          }

          if (parts.pension > 0 && parts.studentLoan > 0) {
            expectSumMatches(workings.thirdCard, pensionAndLoan);
          } else if (parts.pension > 0) {
            assertPayFormulaArithmetic(formatFigureWorking(workings.thirdCard).text, parts.pension);
          } else if (parts.studentLoan > 0) {
            assertPayFormulaArithmetic(
              formatFigureWorking(workings.thirdCard).text,
              parts.studentLoan,
            );
          } else {
            assertPayFormulaArithmetic(
              formatFigureWorking(workings.thirdCard).text,
              parts.nationalInsurance,
            );
          }
        }
      }
    },
    SWEEP_TIMEOUT_MS,
  );

  it("16-18. Debt: Law 16 single-source totalDebt, debt-free date, and paying each month", () => {
    // Card 2,650 (APR 24.9%, min 100) + Loan 14,300 (APR 6%, min 350) + Overdrawn current 350 = 17,300
    // Minimums total = 100 + 350 = 450
    const debts = [
      {
        id: "d1",
        name: "Rewards credit card",
        type: "credit_card" as const,
        balance: 2650,
        apr: 24.9,
        minimumPayment: 100,
        aprKnown: true,
        minimumPaymentEstimated: false,
      },
      {
        id: "d2",
        name: "Car finance",
        type: "loan" as const,
        balance: 14_300,
        apr: 6,
        minimumPayment: 350,
        aprKnown: true,
        minimumPaymentEstimated: false,
      },
    ];
    const accounts = [
      {
        id: "d1",
        name: "Rewards credit card",
        type: "Credit Card",
        balance: -2650,
        monthlyContribution: 100,
      },
      {
        id: "d2",
        name: "Car finance",
        type: "Loan",
        balance: -14_300,
        monthlyContribution: 350,
      },
      { id: "c1", name: "Main current", type: "Current", balance: -350 },
    ];
    const snapshot = new PortfolioSnapshot(accounts, []);
    const debtTotals = selectDebtTotals(snapshot);
    const page = selectDebtPage({
      debts,
      accounts,
      totalDebt: debtTotals.consumerDebt,
      totalDebtWorking: debtTotals.consumerDebtWorking,
    });
    expect(page.totalDebt).toBe(17_300);
    expect(page.monthlyMinimumTotal).toBe(450);

    const totalFmt = expectSumMatches(page.workings.totalDebt, 17_300);
    expect(totalFmt.text).toBe(
      "£2,650 Rewards credit card + £14,300 Car finance + £350 Main current (overdrawn) = £17,300 you owe in total. Student loans and mortgages are left out.",
    );
    const minFmt = expectSumMatches(page.workings.monthlyMinimumTotal, 450);
    expect(minFmt.text).toBe("£100 Rewards credit card + £350 Car finance = £450 a month.");
    const dateFmt = formatFigureWorking(page.workings.debtFreeDate);
    expect(dateFmt.text).toContain(page.debtFreeDate);
    // Copy law (round 5): at most 25 words in each sentence.
    expect(dateFmt.text).toBe(
      `Estimated payoff in ${page.debtFreeDate} at minimum payments of £450 a month. It is worked out month by month from your saved balances, APRs and minimum payments. It assumes no new borrowing, and a cleared debt's payment moves to the next debt.`,
    );
    for (const sentence of dateFmt.text.split(/(?<=\.) /)) {
      expect(sentence.split(" ").length).toBeLessThanOrEqual(25);
    }

    // No working from the calculation that made the total: no working at all (Law 16). The page
    // never rebuilds one from raw accounts or from its own debts.
    const withoutPictureWorking = selectDebtPage({
      debts: [{ id: "d1", name: "Card", type: "credit_card", balance: 1000, minimumPayment: 30 }],
      accounts: [
        { id: "d1", name: "Card", type: "Credit Card", balance: -1000 },
        { id: "c1", name: "Current", type: "Current", balance: -200 },
      ],
      totalDebt: 1200,
    });
    expect(withoutPictureWorking.totalDebt).toBe(1200);
    expect(withoutPictureWorking.workings.totalDebt).toBeNull();
    expect(
      selectDebtPage({
        debts: [{ id: "d1", name: "Card", type: "credit_card", balance: 1000, minimumPayment: 30 }],
        accounts: [],
      }).workings.totalDebt,
    ).toBeNull();

    // Minimums working matches monthlyMinimumTotal when minimumPayment is undefined (Nit 17)
    const missingMinWorking = buildDebtMinimumsWorking({
      debts: [
        {
          id: "d1",
          name: "Card",
          minimumPayment: undefined,
          minimumPaymentGbp: 30,
          minimumPaymentEstimated: false,
        },
      ],
      monthlyMinimumTotal: 0,
      minimumEstimated: false,
    });
    expect(expectSumMatches(missingMinWorking, 0).text).toBe("£0 Card = £0 a month.");

    const summary = selectDebtSummary(snapshot, new Date("2026-10-01T12:00:00Z"));
    expect(summary).not.toBeNull();
    if (!summary) {
      return;
    }
    expect(summary.totalDebt).toBe(17_300);
    expectSumMatches(summary.workings.totalDebt, 17_300);
    expectSumMatches(summary.workings.monthlyMinimumTotal, 450);
    expect(summary.workings.debtFreeDate.kind).toBe("formula");
  });

  it("19-22. Savings: total savings, saved each month, interest next 12m (TAX/RATE), ISA allowance pence & copy", () => {
    // ISA: £20,000, 4% AER, £500/month
    // Easy access: £12,400 (joint 50% -> £6,200), 3% AER, £200/month stored -> £100/month at share
    // Investments (no rate): £30,000
    // Total savings = 20,000 + 6,200 + 30,000 = 56,200
    // Monthly saving = 500 + 100 = 600
    // ISA used on 2026-11-15 (8th month since 6 Apr: Apr,May,Jun,Jul,Aug,Sep,Oct,Nov = 8) -> 500 * 8 = 4,000
    const rawAccounts = [
      {
        id: "isa",
        name: "Cash ISA",
        type: "Saving",
        accountSubtype: "cash_isa",
        balance: 20_000,
        interestRate: 4,
        monthlyContribution: 500,
      },
      {
        id: "ea",
        name: "Easy access",
        type: "Saving",
        balance: 12_400,
        interestRate: 3,
        monthlyContribution: 200,
        ownership: "joint",
        sharePercent: 50,
      },
      {
        id: "inv",
        name: "Stocks ISA",
        type: "Investment",
        accountSubtype: "stocks_and_shares_isa",
        balance: 30_000,
      },
    ];
    const snapshot = new PortfolioSnapshot(rawAccounts, []);
    const totals = selectSavingsTotals(snapshot);
    expect(totals.balance).toBe(56_200);
    const totFmt = expectSumMatches(totals.working, 56_200);
    expect(totFmt.text).toBe(
      "£20,000 Cash ISA + £6,200 Easy access + £30,000 Stocks ISA = £56,200 in savings in total. Joint accounts count your share only.",
    );

    const savingsAccounts = snapshot.getResolvedAccounts().map((r) => {
      const raw = rawAccounts.find((a) => a.id === r.id);
      return { ...raw, balance: r.nominalBalance };
    });
    const monthlyRes = totalMonthlySavingWithWorking(savingsAccounts);
    expect(monthlyRes.total).toBe(600);
    const mFmt = expectSumMatches(monthlyRes.working, 600);
    expect(mFmt.text).toBe(
      "£500 Cash ISA + £100 Easy access = £600 saved each month. Joint accounts count your share only. Accounts with no monthly saving set are not counted.",
    );

    const interest = estimateSavingsInterestNext12Months(savingsAccounts);
    expect(interest).not.toBeNull();
    if (!interest) {
      return;
    }
    expect(interest.accountsCounted).toBe(2);
    const iFmt = expectSumMatches(interest.working, interest.total);
    // F3: the split note uses the parts as shown above it (pence here, as 909 + 202 is not the
    // £1,112 total), never a remainder worked in whole pounds (£203).
    expect(iFmt.text).toBe(
      "£909.22 Cash ISA + £202.41 Easy access = £1,111.63 over the next 12 months. Assumes each rate stays the same and monthly savings go in at the end of the month. £909.22 is tax-free ISA interest and £202.41 is outside an ISA before tax.",
    );

    // F6: ISA interest under 50p (£5 at 4% = £0.20) is shown in pence, never as a bare "£0 Tiny
    // ISA", and keeps its tax-free note. 4,000 x 3.6% = 144; 0.20 + 144.00 = 144.20.
    const tinyIsaInterest = estimateSavingsInterestNext12Months([
      { name: "Tiny ISA", type: "Saving", accountSubtype: "cash_isa", balance: 5, interestRate: 4 },
      { name: "Easy access", type: "Saving", balance: 4000, interestRate: 3.6 },
    ]);
    expect(tinyIsaInterest).not.toBeNull();
    if (tinyIsaInterest) {
      const tinyText = expectSumMatches(tinyIsaInterest.working, tinyIsaInterest.total).text;
      expect(tinyText).toBe(
        "£0.20 Tiny ISA + £144.00 Easy access = £144.20 over the next 12 months. Assumes each rate stays the same and monthly savings go in at the end of the month. £0.20 is tax-free ISA interest and £144.00 is outside an ISA before tax.",
      );
    }
    // One tiny ISA alone still says its interest is tax-free.
    const oneTinyIsa = estimateSavingsInterestNext12Months([
      { name: "Tiny ISA", type: "Saving", accountSubtype: "cash_isa", balance: 5, interestRate: 4 },
    ]);
    expect(formatFigureWorking(defined(oneTinyIsa?.working)).text).toContain(
      "Interest in an ISA is tax-free.",
    );

    const isa = selectIsaAllowanceDetails(rawAccounts, new Date(2026, 10, 15));
    expect(isa.used).toBe(4000);
    const isaFmt = formatFigureWorking(isa.working);
    expect(isaFmt.text).toBe(
      "£500 a month \u00d7 8 months since 6 April = £4,000 paid into adult ISAs. Lump sums, transfers and Junior ISAs are not counted.",
    );

    // ISA pence fallback: £333.33/mo * 8 months = £2,666.64 (displayed figure stays £2,667)
    const isaPence = selectIsaAllowanceDetails(
      [{ name: "Cash ISA", accountSubtype: "cash_isa", monthlyContribution: 333.33 }],
      new Date(2026, 10, 15),
    );
    expect(isaPence.used).toBe(2667);
    const isaPenceFmt = formatFigureWorking(isaPence.working);
    expect(isaPenceFmt.showPence).toBe(true);
    expect(isaPenceFmt.text).toBe(
      "£333.33 a month \u00d7 8 months since 6 April = £2,666.64 paid into adult ISAs. Lump sums, transfers and Junior ISAs are not counted.",
    );

    // ISA capped pence fallback: £2,500.33/mo * 8 = £20,002.64, capped at £20,000
    const isaCappedPence = selectIsaAllowanceDetails(
      [{ name: "Cash ISA", accountSubtype: "cash_isa", monthlyContribution: 2500.33 }],
      new Date(2026, 10, 15),
    );
    expect(isaCappedPence.used).toBe(20_000);
    expect(formatFigureWorking(isaCappedPence.working).text).toBe(
      "£2,500.33 a month \u00d7 8 months since 6 April = £20,002.64, capped at the £20,000 annual ISA allowance. Lump sums, transfers and Junior ISAs are not counted.",
    );

    // No monthly saving set: avoids "saving is saved" (Nit 16)
    const isaNone = selectIsaAllowanceDetails(
      [{ name: "Cash ISA", accountSubtype: "cash_isa", monthlyContribution: 0 }],
      new Date(2026, 10, 15),
    );
    expect(formatFigureWorking(isaNone.working).text).toBe(
      "No regular monthly saving is set on your adult ISA accounts, so nothing is counted against the £20,000 annual allowance. Lump sums, transfers and Junior ISAs are not counted.",
    );
  });

  it("23-24. Pension: total in your pots, going in each month (TAX/RATE), and rate share", () => {
    // Pots: Workplace 241,000 + Personal 58,700 = 299,700
    // Going in: Salary 60,000, employee 5% (250/mo), employer 3% (150/mo), direct pot 100/mo -> 500/mo
    const snapshot = new PortfolioSnapshot(
      [
        { id: "p1", name: "Workplace pension", type: "Pension", balance: 241_000 },
        {
          id: "p2",
          name: "Personal pension",
          type: "Pension",
          balance: 58_700,
          monthlyContribution: 100,
        },
      ],
      [],
    );
    const pots = selectPensionPotsTotal(snapshot);
    expect(pots.total).toBe(299_700);
    const potsFmt = expectSumMatches(pots.working, 299_700);
    expect(potsFmt.text).toBe(
      "£241,000 Workplace pension + £58,700 Personal pension = £299,700 in pensions in total.",
    );

    const goingIn = selectPensionMonthlyGoingIn({
      annualSalary: 60_000,
      employeePercent: 5,
      employerPercent: 3,
      isSalarySacrifice: false,
      passEmployerNi: false,
      directMonthly: 100,
      taxYear: "2026/27",
    });
    expect(goingIn.monthlyTotal).toBe(500);
    const goingInFmt = expectSumMatches(goingIn.working, 500);
    expect(goingInFmt.text).toBe(
      "£250 your 5% contribution + £150 employer 3% contribution + £100 direct pot payments = £500 going in each month.",
    );

    // Rate share (paid in as a share of pay)
    const rateShare = buildPensionRateShareWorking(5, 3);
    expect(formatFigureWorking(rateShare).text).toBe(
      "5% your contribution + 3% employer contribution = 8% of your pay.",
    );

    const rateShareSelector = selectPensionRateShare(5, 3);
    expect(rateShareSelector?.total).toBe(8);
    expect(formatFigureWorking(rateShareSelector?.working ?? rateShare).text).toBe(
      "5% your contribution + 3% employer contribution = 8% of your pay.",
    );

    // Fractional rates keep precision so parts add up to total: 2.25% + 1.25% = 3.5%
    const fracRateShare = selectPensionRateShare(2.25, 1.25);
    expect(fracRateShare?.total).toBe(3.5);
    expect(formatFigureWorking(fracRateShare?.working ?? rateShare).text).toBe(
      "2.25% your contribution + 1.25% employer contribution = 3.5% of your pay.",
    );
    // The card shows the share to one decimal place (PensionWidget: whole, else 1dp). When the
    // exact sum has more places, the working says what it is shown as, never a silent rounding.
    const twoDp = selectPensionRateShare(5.5, 3.39);
    expect(twoDp?.total).toBe(8.89);
    expect(formatFigureWorking(twoDp?.working ?? rateShare).text).toBe(
      "5.5% your contribution + 3.39% employer contribution = 8.89% of your pay, shown as 8.9%.",
    );
    expect(formatFigureWorking(buildPensionRateShareWorking(4.5, 3.25)).text).toBe(
      "4.5% your contribution + 3.25% employer contribution = 7.75% of your pay, shown as 7.8%.",
    );
    // 4.5 + 3.5 = 8: whole, as the card shows it.
    expect(formatFigureWorking(buildPensionRateShareWorking(4.5, 3.5)).text).toBe(
      "4.5% your contribution + 3.5% employer contribution = 8% of your pay.",
    );
    expect(selectPensionRateShare(null, 3)).toBeNull();
    expect(selectPensionRateShare(5, null)).toBeNull();
  });

  it("25-27. Home: mortgage balance, Self Assessment tax due (TAX/RATE), home-strip workings", () => {
    const snapshot = new PortfolioSnapshot(
      [
        {
          id: "m1",
          name: "Main mortgage",
          type: "Mortgage",
          balance: -220_000,
          ownership: "joint",
          sharePercent: 50,
        },
        { id: "p1", name: "Workplace pension", type: "Pension", balance: 50_000 },
        { id: "d1", name: "Credit card", type: "Credit Card", balance: -2000 },
      ],
      [],
    );
    // 25. Mortgage balance (joint 50% of 220,000 = 110,000)
    const mortWorking = buildMortgageBalanceWorking(snapshot);
    const mortFmt = expectSumMatches(mortWorking, 110_000);
    expect(mortFmt.text).toBe(
      "£110,000 Main mortgage = £110,000 owed on your mortgages. Joint accounts count your share only.",
    );

    // Consumer debt working
    const consumerWorking = buildConsumerDebtWorking(snapshot);
    expectSumMatches(consumerWorking, 2000);

    // 26. Self Assessment tax due (TAX/RATE)
    const sa = selectEstimatedTaxDue(
      {
        annualSalary: 50_270,
        employmentType: "employed",
        taxRegion: "ENGLAND",
        studentLoanPlans: [],
        pensionPercent: 0,
        isSalarySacrifice: false,
        monthlyTakeHome: null,
      },
      [
        {
          id: "t1",
          type: "income",
          source: "self-employed",
          category: "self_employed_income",
          name: "Consulting",
          amount: 10_000,
          frequency: "annual",
          date: "2026-06-01",
          endDate: null,
          notes: null,
          ...STORED_TAX_ROW,
        },
      ],
      { taxYear: "2026/27" },
    );
    expect(isFigureKnown(sa)).toBe(true);
    if (isFigureKnown(sa)) {
      expect(sa.value.amount).toBeGreaterThan(0);
      expectSumMatches(sa.value.working, sa.value.amount);
    }

    // Self Assessment covered by PAYE with no NI (property income covered by PAYE, totalNIDue === 0, Nit 18).
    // Room rent £1,500 with £1,500 of repairs: the repairs leave no rental profit, so PAYE covers
    // all the tax. The repairs decide it: the £1,000 property allowance alone would leave £500 of
    // profit and £100 to pay, so a repairs row the engine ignored would fail this case.
    const saCoveredNoNi = selectEstimatedTaxDue(
      {
        annualSalary: 30_000,
        employmentType: "employed",
        taxRegion: "ENGLAND",
        studentLoanPlans: [],
        pensionPercent: 0,
        isSalarySacrifice: false,
        monthlyTakeHome: null,
      },
      [
        {
          id: "r1",
          type: "income",
          source: "rental",
          category: "rental_income",
          name: "Room rent",
          amount: 1500,
          frequency: "annual",
          date: "2026-06-01",
          endDate: null,
          notes: null,
          ...STORED_TAX_ROW,
        },
        {
          id: "r2",
          type: "expense",
          source: "rental",
          category: "repairs_maintenance",
          name: "Repairs",
          amount: 1500,
          frequency: "annual",
          date: "2026-06-01",
          endDate: null,
          notes: null,
          ...STORED_TAX_ROW,
        },
      ],
      { taxYear: "2026/27" },
    );
    expect(isFigureKnown(saCoveredNoNi)).toBe(true);
    if (isFigureKnown(saCoveredNoNi)) {
      expect(saCoveredNoNi.value.amount).toBe(0);
      const coveredText = formatFigureWorking(saCoveredNoNi.value.working).text;
      expect(coveredText).toContain("Total Income Tax of");
      expect(coveredText).not.toContain("Total tax and National Insurance");
    }

    // Home strip carries workings, including short month without double negative (Item 8)
    const budgetFig = selectBudgetTotals([
      {
        id: "i1",
        category: "income",
        name: "Salary",
        amount: 4000,
        frequency: "monthly",
        isIncome: true,
        isEssential: false,
        ownership: "sole",
        sharePercent: null,
      },
      {
        id: "r1",
        category: "housing",
        name: "Rent",
        amount: 1200,
        frequency: "monthly",
        isIncome: false,
        isEssential: true,
        ownership: "sole",
        sharePercent: null,
      },
    ]);
    const strip = selectHomeStripFromRows({
      accounts: snapshot.getResolvedAccounts().map((a) => ({
        id: a.id,
        name: a.name,
        type: a.rawType,
        balance:
          a.rawType === "Mortgage" || a.rawType === "Credit Card"
            ? -a.nominalBalance
            : a.nominalBalance,
      })),
      budgetEntries: [
        {
          id: "i1",
          category: "income",
          name: "Salary",
          amount: 4000,
          frequency: "monthly",
          isIncome: true,
          isEssential: false,
        },
        {
          id: "r1",
          category: "housing",
          name: "Rent",
          amount: 1200,
          frequency: "monthly",
          isIncome: false,
          isEssential: true,
        },
      ],
      today: new Date("2026-10-15T12:00:00Z"),
    });
    expect(strip.first.kind).toBe("leftOver");
    if (strip.first.kind === "leftOver") {
      expectSumMatches(strip.first.working, 2800);
    }
    expect(strip.second.kind).toBe("owed");
    if (strip.second.kind === "owed") {
      expectSumMatches(strip.second.working, 2000);
    }

    const shortStrip = selectHomeStripFromRows({
      budgetEntries: [
        {
          id: "i1",
          category: "income",
          name: "Salary",
          amount: 1000,
          frequency: "monthly",
          isIncome: true,
          isEssential: false,
        },
        {
          id: "r1",
          category: "housing",
          name: "Rent",
          amount: 2000,
          frequency: "monthly",
          isIncome: false,
          isEssential: true,
        },
      ],
      today: new Date("2026-10-15T12:00:00Z"),
    });
    expect(shortStrip.first.kind).toBe("short");
    if (shortStrip.first.kind === "short") {
      // Home's card shows the shortfall with no minus (£1,000 under "Short each month", as
      // Budget's hero; Marc, 16 Dec 2026), so its working is the shortfall's, ending on £1,000.
      expect(shortStrip.first.figure).toBe(1000);
      const shortStripFmt = expectSumMatches(shortStrip.first.working, 1000);
      expect(shortStripFmt.text).toBe(
        "£2,000 going out \u2212 £1,000 money in = £1,000 short each month. Money in is your income after tax. Going out is the bills and spending in your budget.",
      );
      expect(formatFigureWorking(defined(shortStrip.first.working)).buttonLabel).toBe(
        "How short each month is worked out",
      );
    }

    const hb = homeStripBudget({
      budget: budgetFig,
      takeHome: { status: "unknown", missing: ["annualSalary"] },
      budgetRows: [],
      savedRows: [{ amount: 1200, isIncome: false }],
    });
    const strip2 = selectHomeStrip({
      budget: hb,
      consumerDebt: 2000,
      consumerDebtWorking: consumerWorking,
      pensionPot: 50_000,
      pensionPotWorking: selectPensionPotsTotal(snapshot).working,
    });
    if (strip2.first.kind === "leftOver") {
      expect(strip2.first.working).toBeDefined();
    }

    // FinancialPicture exposes Home's extra workings including pensionRateShare
    const pic = buildFinancialPicture(
      {
        profile: {
          annualSalary: 50_270,
          employmentType: "employed",
          taxRegion: "ENGLAND",
          studentLoanPlans: [],
          pensionPercent: 5,
          pensionEmployerPercent: 3,
          isSalarySacrifice: false,
          monthlyTakeHome: null,
        },
        netWorthBasis: { countProperty: true, countStudentLoan: false, countPension: true },
        accounts: [
          { id: "m1", name: "Main mortgage", type: "Mortgage", balance: -110_000 },
          { id: "p1", name: "Workplace pension", type: "Pension", balance: 50_000 },
          { id: "d1", name: "Card", type: "Credit Card", balance: -2000 },
          {
            id: "isa",
            name: "Cash ISA",
            type: "Saving",
            accountSubtype: "cash_isa",
            balance: 10_000,
            monthlyContribution: 250,
          },
        ],
        details: [],
        budget: [],
        taxRecords: [],
      },
      { taxYear: "2026/27", asOf: new Date(2026, 9, 15) },
    );
    expect(pic.pensionPotsWorking).toBeDefined();
    expect(pic.pensionRateShare?.total).toBe(8);
    expect(pic.mortgageBalanceWorking).toBeDefined();
    expect(pic.consumerDebtWorking).toBeDefined();
    expect(pic.isaAllowanceWorking).toBeDefined();
  });

  it("F4 and F5: safe to spend at its floor and breathing room with no savings state no sum", () => {
    const rows = [
      budgetRow("Pay", 1800, { isIncome: true, isEssential: false, category: "income" }),
      budgetRow("Rent", 1350, { isEssential: true, category: "housing" }),
      budgetRow("Energy", 210, { isEssential: true, category: "bills" }),
      budgetRow("Saver", 300, { isEssential: false, category: "savings" }),
    ];
    // F4: 1,350 + 210 + 300 = 1,860 is more than the 1,800 coming in. The engine floors safe to
    // spend at £0; the sentence says so and writes no "1,800 − 1,860" it did not show.
    const sts = selectSafeToSpend(
      { status: "unknown", missing: ["annualSalary"] },
      rows,
      new PortfolioSnapshot([], []),
    );
    if (!isFigureKnown(sts)) {
      throw new Error("expected safe to spend");
    }
    expect(sts.value.monthly).toBe(0);
    expect(formatFigureWorking(sts.value.working).text).toBe(
      "Essential bills, debt and savings of £1,860 are more than money in of £1,800, so safe to spend stops at £0 a month.",
    );
    // Whole pounds that would read the same are shown in pence: 1,800.40 against 1,800.45.
    const close = selectSafeToSpend(
      { status: "unknown", missing: ["annualSalary"] },
      [
        budgetRow("Pay", 1800.4, { isIncome: true, isEssential: false, category: "income" }),
        budgetRow("Rent", 1800.45, { isEssential: true, category: "housing" }),
      ],
      new PortfolioSnapshot([], []),
    );
    if (!isFigureKnown(close)) {
      throw new Error("expected safe to spend");
    }
    expect(formatFigureWorking(close.value.working).text).toBe(
      "Essential bills, debt and savings of £1,800.45 are more than money in of £1,800.40, so safe to spend stops at £0 a month.",
    );

    // F5: no money to draw on (the current account is overdrawn). The figure reads "0 months".
    const moc = selectMonthsOfCover(
      rows,
      new PortfolioSnapshot([{ id: "c", name: "Current", type: "Current", balance: -120 }], []),
    );
    if (!isFigureKnown(moc)) {
      throw new Error("expected breathing room");
    }
    expect(moc.value.months).toBe(0);
    expect(formatFigureWorking(moc.value.workings.months).text).toBe(
      "With no money to draw on, 0 months of £1,560 essential spending a month are covered. Current, savings and investment accounts count at your share. Pensions and overdrawn accounts are left out.",
    );
  });

  it(
    "property: budget workings add up exactly with weekly, yearly, joint and pence rows",
    () => {
      // Round 2 blocker: each row is rounded to the penny but left over and spending are rounded
      // once, so the parts could miss the total by 1p and opening the working threw. Every budget
      // working must now carry its own stated rounding part, add up as shown, and never throw.
      const rowArb = fc.record({
        pence: fc.integer({ min: 1, max: 500_000 }),
        frequency: fc.constantFrom("monthly", "weekly", "annual"),
        joint: fc.boolean(),
        share: fc.constantFrom(null, 25, 33, 40, 50, 60, 70),
        kind: fc.constantFrom("essential", "debt", "other", "savings"),
      });
      const snap = new PortfolioSnapshot(
        [
          { id: "c", name: "Current", type: "Current", balance: 1500.37 },
          {
            id: "card",
            name: "Card",
            type: "Credit Card",
            balance: -900,
            monthlyContribution: 27.5,
          },
        ],
        [],
      );
      fc.assert(
        fc.property(
          fc.array(rowArb, { minLength: 1, maxLength: 3 }),
          fc.array(rowArb, { minLength: 1, maxLength: 8 }),
          (incomeRows, spendRows) => {
            const toRow = (r: (typeof incomeRows)[number], i: number, isIncome: boolean) => ({
              id: `${isIncome ? "in" : "out"}${i}`,
              name: `${isIncome ? "Income" : "Row"} ${i}`,
              amount: r.pence / 100,
              frequency: r.frequency,
              isIncome,
              isEssential: !isIncome && (r.kind === "essential" || r.kind === "debt"),
              category: isIncome
                ? "income"
                : r.kind === "savings"
                  ? "savings"
                  : r.kind === "debt"
                    ? "debt"
                    : r.kind === "essential"
                      ? "bills"
                      : "expenses",
              ownership: r.joint ? "joint" : "sole",
              sharePercent: r.joint ? r.share : null,
            });
            const rows = [
              ...incomeRows.map((r, i) => toRow(r, i, true)),
              ...spendRows.map((r, i) => toRow(r, i, false)),
            ];
            const bt = selectBudgetTotals(rows);
            if (!isFigureKnown(bt)) {
              return;
            }
            const w = bt.value.workings;
            // A joint 1p yearly row is under half a penny a month, so it can leave no income.
            if (bt.value.hasIncome) {
              expectSumMatches(w.surplus, bt.value.surplus);
              expectSumMatches(w.income, bt.value.income);
            }
            if (w.shortfall) {
              expectSumMatches(w.shortfall, Math.abs(bt.value.surplus));
            }
            expectSumMatches(w.goingOut);
            expectSumMatches(w.outgoings, bt.value.outgoings);

            const moc = selectMonthsOfCover(rows, snap);
            if (isFigureKnown(moc)) {
              expectSumMatches(moc.value.workings.liquidCash, moc.value.liquidCash);
              expectSumMatches(moc.value.workings.monthlyEssentials, moc.value.monthlyEssentials);
            }
            const sts = selectSafeToSpend(
              { status: "unknown", missing: ["annualSalary"] },
              rows,
              snap,
            );
            if (isFigureKnown(sts) && sts.value.working.kind === "sum") {
              expectSumMatches(sts.value.working, sts.value.monthly);
            }
          },
        ),
        { seed: 20_261_203, numRuns: 3000 },
      );
    },
    SWEEP_TIMEOUT_MS,
  );

  it("a negative income row is never written off as rounding: it is its own part", () => {
    // `amount` is signed money in the API, so a -£50 income row can reach the engine. Money in
    // counts it (2,400 - 50 = 2,350), and the working lists it as a part taken away:
    // 2,400 Pay - 50 Refund = 2,350, so the parts add up with no "rounding" part.
    const bt = selectBudgetTotals([
      {
        id: "pay",
        name: "Pay",
        amount: 2400,
        frequency: "monthly",
        isIncome: true,
        isEssential: false,
        category: "income",
      },
      {
        id: "refund",
        name: "Refund",
        amount: -50,
        frequency: "monthly",
        isIncome: true,
        isEssential: false,
        category: "income",
      },
    ]);
    if (!isFigureKnown(bt)) {
      throw new Error("expected a known budget");
    }
    expect(bt.value.income).toBe(2350);
    const income = bt.value.workings.income;
    if (income?.kind !== "sum") {
      throw new Error("expected a money in sum");
    }
    expect(income.parts.map((p) => [p.labelKey, p.sign, p.amount])).toEqual([
      ["pay", "+", 2400],
      ["refund", "-", 50],
    ]);
    expect(income.notes).toBeUndefined();
    expect(figureWorkingMismatch(income)).toBeNull();
  });

  it("left over can miss by a penny: money in, going out, saved and the total are each rounded", () => {
    // Income 10.006 rounds up to 10.01. Going out is the two spending rows added, then rounded
    // once: 1.004 + 1.004 = 2.008, so 2.01 (owner answer 3B). Saved 1.004 rounds down to 1.00.
    // Left over is rounded once from the rows: 10.006 - 3.012 = 6.994, so 6.99.
    // 10.01 - 2.01 - 1.00 = 7.00, which is 1p over 6.99: the working states 1p of rounding.
    const bt = selectBudgetTotals([
      budgetRow("Pay", 10.006, { isIncome: true, category: "income" }),
      budgetRow("Rent", 1.004, { isEssential: true, category: "housing" }),
      budgetRow("Treats", 1.004),
      budgetRow("Saver", 1.004, { category: "savings" }),
    ]);
    if (!isFigureKnown(bt)) {
      throw new Error("expected a known budget");
    }
    expect(bt.value.surplus).toBe(6.99);
    expect(expectSumMatches(bt.value.workings.surplus, 6.99).text).toBe(
      "£10.01 money in \u2212 £2.01 going out \u2212 £1.00 saved \u2212 £0.01 rounding = £6.99 left over each month. Money in is your income after tax. Going out is the bills and spending in your budget. Saved is the savings in your budget. Each amount is rounded to the penny, so £0.01 of rounding makes the parts add up.",
    );
  });

  it("the reported budget (rent £950, groceries £65 a week, coffee £20 a week) opens every working", () => {
    const rows = [
      {
        id: "pay",
        name: "Pay",
        amount: 2400,
        frequency: "monthly",
        isIncome: true,
        isEssential: false,
        category: "income",
      },
      {
        id: "rent",
        name: "Rent",
        amount: 950,
        frequency: "monthly",
        isIncome: false,
        isEssential: true,
        category: "housing",
      },
      {
        id: "groc",
        name: "Groceries",
        amount: 65,
        frequency: "weekly",
        isIncome: false,
        isEssential: true,
        category: "expenses",
      },
      {
        id: "cof",
        name: "Coffee",
        amount: 20,
        frequency: "weekly",
        isIncome: false,
        isEssential: false,
        category: "expenses",
      },
      {
        id: "sav",
        name: "Saver",
        amount: 100,
        frequency: "monthly",
        isIncome: false,
        isEssential: false,
        category: "savings",
      },
    ];
    const bt = selectBudgetTotals(rows);
    if (!isFigureKnown(bt)) {
      throw new Error("expected a known budget");
    }
    // Groceries 65 x 52 / 12 = 281.6667 and coffee 20 x 52 / 12 = 86.6667. Rounded one by one they
    // are 281.67 and 86.67, so essentials 1,231.67 and other spending 86.67 add to 1,318.34; the
    // spending figure is 1,318.33 (rounded once from the rows: 950 + 281.6667 + 86.6667 =
    // 1,318.3333). Going out is that same 1,318.33, saved 100 (owner answer 3B). Left over:
    // 2,400 - 1,318.33 - 100 = 981.67, the engine's own figure, so no rounding part and the
    // working shows whole pounds: 2,400 - 1,318 - 100 = 982.
    expect(bt.value.surplus).toBe(981.67);
    expect(bt.value.outgoings).toBe(1318.33);
    expect(expectSumMatches(bt.value.workings.surplus, 981.67).text).toBe(
      "£2,400 money in \u2212 £1,318 going out \u2212 £100 saved = £982 left over each month. Money in is your income after tax. Going out is the bills and spending in your budget. Saved is the savings in your budget.",
    );
    expect(expectSumMatches(bt.value.workings.goingOut, 1318.33).text).toBe(
      "£1,231.67 essential bills and debt + £86.67 other spending \u2212 £0.01 rounding = £1,318.33 going out each month. The savings in your budget are shown on their own, as Saved. Each amount is rounded to the penny, so £0.01 of rounding makes the parts add up.",
    );
    expect(expectSumMatches(bt.value.workings.outgoings, 1318.33).text).toBe(
      "£1,231.67 essential bills and debt + £86.67 other spending \u2212 £0.01 rounding = £1,318.33 spending each month. Planned savings in your budget are not counted here. Each amount is rounded to the penny, so £0.01 of rounding makes the parts add up.",
    );
  });

  it("property: all sum and formula builders obey their displayed arithmetic", () => {
    fc.assert(
      fc.property(
        fc.record({
          cash: fc.integer({ min: 0, max: 200_000 }),
          isaPence: fc.integer({ min: 100, max: 250_000 }),
          loan: fc.integer({ min: 100, max: 150_000 }),
          loanMin: fc.integer({ min: 10, max: 1500 }),
          mortgage: fc.integer({ min: 10_000, max: 300_000 }),
          pensionPot: fc.integer({ min: 100, max: 200_000 }),
          prevNw: fc.integer({ min: -50_000, max: 100_000 }),
          currNw: fc.integer({ min: -50_000, max: 100_000 }),
          salary: fc.integer({ min: 13_000, max: 120_000 }),
          budgetIn: fc.integer({ min: 200, max: 10_000 }),
          rent: fc.integer({ min: 100, max: 5000 }),
          dining: fc.integer({ min: 50, max: 3000 }),
          isaRate: fc.integer({ min: 10, max: 60 }),
          empPct: fc.integer({ min: 1, max: 12 }),
          erPct: fc.integer({ min: 1, max: 10 }),
        }),
        (d) => {
          const isaMonthly = d.isaPence / 100;
          const snap = new PortfolioSnapshot(
            [
              {
                id: "c",
                name: "Cash ISA",
                type: "Saving",
                accountSubtype: "cash_isa",
                balance: d.cash,
                interestRate: d.isaRate / 10,
                monthlyContribution: isaMonthly,
              },
              { id: "s2", name: "Easy Saver", type: "Saving", balance: 5000, interestRate: 3 },
              {
                id: "l",
                name: "Loan",
                type: "Loan",
                balance: -d.loan,
                interestRate: 8,
                monthlyContribution: d.loanMin,
              },
              { id: "m", name: "Mortgage", type: "Mortgage", balance: -d.mortgage },
              { id: "p", name: "Pension", type: "Pension", balance: d.pensionPot },
            ],
            [],
          );

          const nw = selectNetWorth(snap, {
            countProperty: true,
            countStudentLoan: false,
            countPension: true,
          });
          expectSumMatches(nw.workings.netWorth, nw.netWorth);
          expectSumMatches(nw.workings.totalAssets, nw.totalAssets);
          expectSumMatches(nw.workings.totalLiabilities, nw.totalLiabilities);

          const cmp = selectRecordedMonthComparison(
            [
              { month: "2026-09", netWorth: d.prevNw, allCarried: false },
              { month: "2026-10", netWorth: d.currNw, allCarried: false },
            ],
            "2026-10",
          );
          if (cmp.comparison) {
            expectSumMatches(cmp.comparison.working, cmp.comparison.netWorthChange);
          }

          const budgetRows = [
            {
              id: "i",
              category: "income",
              name: "Pay",
              amount: d.budgetIn,
              frequency: "monthly",
              isIncome: true,
              isEssential: false,
            },
            {
              id: "r",
              category: "housing",
              name: "Rent",
              amount: d.rent,
              frequency: "monthly",
              isIncome: false,
              isEssential: true,
            },
            {
              id: "d",
              category: "expenses",
              name: "Dining",
              amount: d.dining,
              frequency: "monthly",
              isIncome: false,
              isEssential: false,
            },
          ];
          const bt = selectBudgetTotals(budgetRows);
          if (isFigureKnown(bt)) {
            expectSumMatches(bt.value.workings.surplus, bt.value.surplus);
            if (bt.value.workings.shortfall) {
              expectSumMatches(bt.value.workings.shortfall, Math.abs(bt.value.surplus));
            }
            expectSumMatches(bt.value.workings.income, bt.value.income);
            expectSumMatches(bt.value.workings.goingOut);
            expectSumMatches(bt.value.workings.outgoings, bt.value.outgoings);
          }

          const sts = selectSafeToSpend(
            { status: "unknown", missing: ["annualSalary"] },
            budgetRows,
            snap,
          );
          if (isFigureKnown(sts)) {
            if (sts.value.working.kind === "sum") {
              expectSumMatches(sts.value.working, sts.value.monthly);
            } else {
              assertCleanCopy(formatFigureWorking(sts.value.working).text);
            }
          }

          const moc = selectMonthsOfCover(budgetRows, snap);
          if (isFigureKnown(moc)) {
            assertCleanCopy(formatFigureWorking(moc.value.workings.months).text);
            expectSumMatches(moc.value.workings.liquidCash, moc.value.liquidCash);
            expectSumMatches(moc.value.workings.monthlyEssentials, moc.value.monthlyEssentials);
          }

          const dt = selectDebtTotals(snap);
          expectSumMatches(dt.consumerDebtWorking, dt.consumerDebt);
          const ds = selectDebtSummary(snap, new Date("2026-10-01T12:00:00Z"));
          if (ds) {
            expectSumMatches(ds.workings.totalDebt, ds.totalDebt);
            expectSumMatches(ds.workings.monthlyMinimumTotal, ds.monthlyMinimumTotal);
            assertCleanCopy(formatFigureWorking(ds.workings.debtFreeDate).text);
          }

          const sav = selectSavingsTotals(snap);
          expectSumMatches(sav.working, sav.balance);
          const savAccounts = snap.getResolvedAccounts().filter((a) => a.rawType === "Saving");
          const interest = estimateSavingsInterestNext12Months(
            savAccounts.map((a) => ({
              name: a.name,
              type: a.rawType,
              balance: a.nominalBalance,
              interestRate: a.interestRate,
              monthlyContribution: a.monthlyContribution,
            })),
          );
          if (interest) {
            expectSumMatches(interest.working, interest.total);
          }

          const isa = selectIsaAllowanceDetails(
            [{ name: "Cash ISA", accountSubtype: "cash_isa", monthlyContribution: isaMonthly }],
            new Date(2026, 10, 15),
          );
          const isaFmt = formatFigureWorking(isa.working);
          assertCleanCopy(isaFmt.text);
          const isaMatch =
            /£([\d,]+(?:\.\d{2})?) a month \u00d7 8 months since 6 April = £([\d,]+(?:\.\d{2})?)/.exec(
              isaFmt.text,
            );
          expect(isaMatch).not.toBeNull();
          if (isaMatch?.[1] && isaMatch[2]) {
            const m = Number(isaMatch[1].replaceAll(",", ""));
            const prod = Number(isaMatch[2].replaceAll(",", ""));
            expect(Math.round(m * 8 * 100)).toBe(Math.round(prod * 100));
          }

          const pots = selectPensionPotsTotal(snap);
          expectSumMatches(pots.working, pots.total);
          const goingIn = selectPensionMonthlyGoingIn({
            annualSalary: d.salary,
            employeePercent: d.empPct,
            employerPercent: d.erPct,
            taxYear: "2026/27",
          });
          if (goingIn.monthlyTotal !== null) {
            expectSumMatches(goingIn.working, goingIn.monthlyTotal);
          }
          const rateShare = selectPensionRateShare(d.empPct, d.erPct);
          if (rateShare) {
            expect(rateShare.total).toBe(d.empPct + d.erPct);
            assertCleanCopy(formatFigureWorking(rateShare.working).text);
          }
          // Two-decimal rates: the sentence's last figure is the one the card shows.
          const fracShare = selectPensionRateShare(d.empPct + d.isaRate / 100, d.erPct + 0.05);
          if (fracShare) {
            const text = formatFigureWorking(fracShare.working).text;
            const shown = Number.isInteger(fracShare.total)
              ? `${fracShare.total}%`
              : `${(Math.round(fracShare.total * 10) / 10).toFixed(1)}%`;
            expect(
              text.endsWith(`${shown} of your pay.`) || text.endsWith(`shown as ${shown}.`),
            ).toBe(true);
          }

          expectSumMatches(buildMortgageBalanceWorking(snap), d.mortgage);
        },
      ),
      { seed: 42, numRuns: 30 },
    );
  });
});
