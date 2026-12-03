// @vitest-environment node

import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { selectDebtPage } from "./debt-page.js";
import { type FigureWorking, formatFigureWorking, sumWorkingParts } from "./figure-working.js";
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
} from "./workplace-pension.js";

function expectSumMatches(w: FigureWorking) {
  expect(w.kind).toBe("sum");
  if (w.kind !== "sum") return;
  // Working arithmetic matches total within 1p rounding drift on sub-penny rows.
  expect(Math.abs(sumWorkingParts(w.parts) - w.total)).toBeLessThan(0.015);
  const f = formatFigureWorking(w);
  expect(f.text).not.toContain("\u2014");
  expect(f.text).not.toContain("\u2013");
  expect(f.text).not.toContain("!");
  expect(f.text).not.toContain("&");
  return f;
}

describe("all 27 FigureWorking builders beside real engine functions", () => {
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
          balance: 400000,
          ownership: "joint",
          sharePercent: 50,
        },
        { id: "isa", name: "Cash ISA", type: "Saving", balance: 25000 },
        {
          id: "mort",
          name: "Joint mortgage",
          type: "Mortgage",
          balance: -150000,
          ownership: "joint",
          sharePercent: 50,
        },
        { id: "curr", name: "Current account", type: "Current", balance: -500 },
        { id: "sl", name: "Student loan", type: "Student Loan", balance: -18000 },
      ],
      [],
    );
    const nw = selectNetWorth(snapshot, { countProperty: true, countStudentLoan: false });
    expect(nw.netWorth).toBe(149500);
    expect(nw.totalAssets).toBe(225000);
    expect(nw.totalLiabilities).toBe(75500);

    const nwFmt = expectSumMatches(nw.workings.netWorth)!;
    expect(nwFmt.text).toBe(
      "£225,000 what you own \u2212 £75,500 what you owe = £149,500. Accounts you have chosen not to count (student loan) are left out.",
    );
    const ownFmt = expectSumMatches(nw.workings.totalAssets)!;
    expect(ownFmt.text).toBe(
      "£200,000 Home + £25,000 Cash ISA = £225,000 you own in total. Joint accounts count your share only.",
    );
    const oweFmt = expectSumMatches(nw.workings.totalLiabilities)!;
    expect(oweFmt.text).toBe(
      "£75,000 Joint mortgage + £500 Current account (overdrawn) = £75,500 you owe in total. Accounts you have chosen not to count (student loan) are left out. Joint accounts count your share only.",
    );
  });

  it("4. Net worth history: net worth change across recorded months", () => {
    // July: 50,000; August: carried (skipped); September: 53,200 -> 53,200 - 50,000 = +3,200
    const res = selectRecordedMonthComparison(
      [
        { month: "2026-07", netWorth: 50000, allCarried: false },
        { month: "2026-08", netWorth: 50000, allCarried: true },
        { month: "2026-09", netWorth: 53200, allCarried: false },
      ],
      "2026-09",
      ["studentLoan"],
    );
    expect(res.comparison?.netWorthChange).toBe(3200);
    const f = expectSumMatches(res.comparison!.working)!;
    expect(f.text).toBe(
      "£53,200 in September 2026 \u2212 £50,000 in July 2026 = +£3,200. Months without a recorded check-in in between are skipped. Accounts you have chosen not to count (student loan) are left out.",
    );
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
    if (!isFigureKnown(fig)) return;
    const v = fig.value;
    expect(v.surplus).toBe(2033.33);

    expectSumMatches(v.workings.surplus!);
    expectSumMatches(v.workings.income!);
    const goingOutFmt = expectSumMatches(v.workings.goingOut)!;
    expect(goingOutFmt.text).toBe(
      "£1,500 essential bills and debt + £400 other spending + £500 planned savings = £2,400 going out each month.",
    );
    const outgoingsFmt = expectSumMatches(v.workings.outgoings)!;
    expect(outgoingsFmt.text).toBe(
      "£1,500 essential bills and debt + £400 other spending = £1,900 spending each month. Planned savings in your budget are not counted here.",
    );

    const snapshot = new PortfolioSnapshot([], []);
    const sts = selectSafeToSpend({ status: "unknown", missing: ["annualSalary"] }, rows, snapshot);
    expect(isFigureKnown(sts)).toBe(true);
    if (isFigureKnown(sts)) {
      expect(sts.value.monthly).toBe(2433.33);
      expectSumMatches(sts.value.working);
    }

    // Short case: 1,500 income - 1,900 going out = -400 (short by 400)
    const shortFig = selectBudgetTotals([
      { ...rows[0]!, amount: 1500, linked: undefined },
      rows[2]!,
      rows[3]!,
      rows[4]!,
    ]);
    if (isFigureKnown(shortFig)) {
      const shortAbs = expectSumMatches(shortFig.value.workings.shortfall!)!;
      expect(shortAbs.text).toBe(
        "£1,900 going out \u2212 £1,500 money in = £400 short each month. Money in is your income after tax. Going out is the bills, spending and savings in your budget.",
      );
      const shortSigned = expectSumMatches(shortFig.value.workings.surplus!)!;
      expect(shortSigned.text).toBe(
        "£1,500 money in \u2212 £1,900 going out = \u2212£400 short each month. Money in is your income after tax. Going out is the bills, spending and savings in your budget.",
      );
    }
  });

  it("9-11. Budget: breathing room months, savings liquidCash, monthly essentials", () => {
    // Liquid cash: Current 3,000 + Saving 6,000 = 9,000 (Investment 10,000 left out, Overdrawn current 0)
    // Essentials: Rent 1,200 + debt account minimum 150 + essential savings 150 = 1,500
    // Months = 9,000 / 1,500 = 6.0 months ("about 6 months")
    const snapshot = new PortfolioSnapshot(
      [
        { id: "c1", name: "Main current", type: "Current", balance: 3000 },
        { id: "s1", name: "Emergency fund", type: "Saving", balance: 6000 },
        { id: "inv1", name: "Stocks", type: "Investment", balance: 10000 },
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
    if (!isFigureKnown(moc)) return;
    expect(moc.value.months).toBe(6);
    expect(moc.value.liquidCash).toBe(9000);
    expect(moc.value.monthlyEssentials).toBe(1500);

    const monthsFmt = formatFigureWorking(moc.value.workings.months);
    expect(monthsFmt.text).toBe(
      "£9,000 savings divided by £1,500 essential spending a month = about 6 months. Current and savings accounts count at your share. Investments, pensions and overdrawn accounts are left out.",
    );
    const cashFmt = expectSumMatches(moc.value.workings.liquidCash)!;
    expect(cashFmt.text).toBe(
      "£3,000 Main current + £6,000 Emergency fund = £9,000 to draw on. Current and savings accounts count at your share. Investments, pensions and overdrawn accounts are left out.",
    );
    const essFmt = expectSumMatches(moc.value.workings.monthlyEssentials)!;
    expect(essFmt.text).toBe(
      "£1,200 essential bills + £150 debt minimum payments + £150 essential savings = £1,500 in essential spending each month.",
    );
  });

  it("12-15. Pay (TAX/RATE): take-home pay, pay before tax, tax and NI, pension and student loan", () => {
    const th = selectTakeHome(
      {
        annualSalary: 60000,
        employmentType: "employed",
        pensionPercent: 5,
        isSalarySacrifice: false,
        pensionMethod: "net-pay",
        taxRegion: "ENGLAND_NI_WALES",
        studentLoanPlans: ["PLAN_2"],
        monthlyTakeHome: null,
      },
      { taxYear: "2026/27" },
    );
    expect(isFigureKnown(th)).toBe(true);
    if (!isFigureKnown(th) || th.value.basis !== "worked-out") return;
    const { monthlyParts: p, workings: w } = th.value;
    // Monthly gross: 60,000 / 12 = 5,000
    expect(p.takeHome).toBe(
      Math.round(60000 / 12) - p.incomeTax - p.nationalInsurance - p.pension - p.studentLoan,
    );
    const heroFmt = expectSumMatches(w.takeHome)!;
    expect(heroFmt.text).toContain("£5,000 pay before tax");
    expect(heroFmt.text).toContain("At 2026/27 UK rates.");

    const beforeTaxFmt = formatFigureWorking(w.payBeforeTax);
    expect(beforeTaxFmt.text).toBe(
      "£60,000 saved salary before tax divided by 12 = £5,000 a month.",
    );

    const secondFmt = expectSumMatches(w.secondCard)!;
    expect(secondFmt.text).toContain("Income Tax");
    expect(secondFmt.text).toContain("National Insurance");

    const thirdFmt = expectSumMatches(w.thirdCard)!;
    expect(thirdFmt.text).toContain("pension");
    expect(thirdFmt.text).toContain("student loan");
  });

  it("16-18. Debt: total you owe (including overdrawn current), debt-free date, paying each month", () => {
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
        balance: 14300,
        apr: 6,
        minimumPayment: 350,
        aprKnown: true,
        minimumPaymentEstimated: false,
      },
    ];
    const accounts = [
      { id: "d1", name: "Rewards credit card", type: "Credit Card", balance: -2650 },
      { id: "d2", name: "Car finance", type: "Loan", balance: -14300 },
      { id: "c1", name: "Main current", type: "Current", balance: -350 },
    ];
    const snapshot = new PortfolioSnapshot(accounts, []);
    const page = selectDebtPage({
      debts,
      accounts,
      totalDebt: selectDebtTotals(snapshot).consumerDebt,
    });
    expect(page.totalDebt).toBe(17300);
    expect(page.monthlyMinimumTotal).toBe(450);

    const totalFmt = expectSumMatches(page.workings.totalDebt)!;
    expect(totalFmt.text).toBe(
      "£2,650 Rewards credit card + £14,300 Car finance + £350 Main current (overdrawn) = £17,300 you owe in total. Student loans and mortgages are left out.",
    );
    const minFmt = expectSumMatches(page.workings.monthlyMinimumTotal)!;
    expect(minFmt.text).toBe("£100 Rewards credit card + £350 Car finance = £450 a month.");
    const dateFmt = formatFigureWorking(page.workings.debtFreeDate);
    expect(dateFmt.text).toContain(page.debtFreeDate);
    expect(dateFmt.text).toContain("minimum payments");

    const summary = selectDebtSummary(snapshot, new Date("2026-10-01T12:00:00Z"))!;
    expect(summary.totalDebt).toBe(17300);
    expectSumMatches(summary.workings.totalDebt);
    expectSumMatches(summary.workings.monthlyMinimumTotal);
    expect(summary.workings.debtFreeDate.kind).toBe("formula");
  });

  it("19-22. Savings: total savings, saved each month, interest next 12m (TAX/RATE), ISA allowance (TAX/RATE)", () => {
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
        balance: 20000,
        interestRate: 4,
        monthlyContribution: 500,
      },
      {
        id: "ea",
        name: "Easy access",
        type: "Saving",
        balance: 12400,
        interestRate: 3,
        monthlyContribution: 200,
        ownership: "joint",
        sharePercent: 50,
      },
      {
        id: "inv",
        name: "Stocks ISA",
        type: "Investment",
        accountSubtype: "stocks_shares_isa",
        balance: 30000,
      },
    ];
    const snapshot = new PortfolioSnapshot(rawAccounts, []);
    const totals = selectSavingsTotals(snapshot);
    expect(totals.balance).toBe(56200);
    const totFmt = expectSumMatches(totals.working)!;
    expect(totFmt.text).toBe(
      "£20,000 Cash ISA + £6,200 Easy access + £30,000 Stocks ISA = £56,200 in savings in total. Joint accounts count your share only.",
    );

    const savingsAccounts = snapshot.getResolvedAccounts().map((r) => {
      const raw = rawAccounts.find((a) => a.id === r.id)!;
      return { ...raw, balance: r.nominalBalance };
    });
    const monthlyRes = totalMonthlySavingWithWorking(savingsAccounts);
    expect(monthlyRes.total).toBe(600);
    const mFmt = expectSumMatches(monthlyRes.working!)!;
    expect(mFmt.text).toBe(
      "£500 Cash ISA + £100 Easy access = £600 saved each month. Joint accounts count your share only. Accounts with no monthly saving set are not counted.",
    );

    const interest = estimateSavingsInterestNext12Months(savingsAccounts)!;
    expect(interest.accountsCounted).toBe(2);
    expectSumMatches(interest.working);
    const iFmt = formatFigureWorking(interest.working);
    expect(iFmt.text).toContain("Cash ISA");
    expect(iFmt.text).toContain("Easy access");
    expect(iFmt.text).toContain("tax-free");

    const isa = selectIsaAllowanceDetails(rawAccounts, new Date(2026, 10, 15));
    expect(isa.used).toBe(4000);
    const isaFmt = formatFigureWorking(isa.working);
    expect(isaFmt.text).toBe(
      "£500 a month \u00d7 8 months since 6 April = £4,000 paid into adult ISAs. Lump sums, transfers and Junior ISAs are not counted.",
    );
  });

  it("23-24. Pension: total in your pots, going in each month (TAX/RATE)", () => {
    // Pots: Workplace 241,000 + Personal 58,700 = 299,700
    // Going in: Salary 60,000, employee 5% (250/mo), employer 3% (150/mo), direct pot 100/mo -> 500/mo
    const snapshot = new PortfolioSnapshot(
      [
        { id: "p1", name: "Workplace pension", type: "Pension", balance: 241000 },
        {
          id: "p2",
          name: "Personal pension",
          type: "Pension",
          balance: 58700,
          monthlyContribution: 100,
        },
      ],
      [],
    );
    const pots = selectPensionPotsTotal(snapshot);
    expect(pots.total).toBe(299700);
    const potsFmt = expectSumMatches(pots.working)!;
    expect(potsFmt.text).toBe(
      "£241,000 Workplace pension + £58,700 Personal pension = £299,700 in pensions in total.",
    );

    const goingIn = selectPensionMonthlyGoingIn({
      annualSalary: 60000,
      employeePercent: 5,
      employerPercent: 3,
      isSalarySacrifice: false,
      passEmployerNi: false,
      directMonthly: 100,
      taxYear: "2026/27",
    });
    expect(goingIn.monthlyTotal).toBe(500);
    const goingInFmt = expectSumMatches(goingIn.working!)!;
    expect(goingInFmt.text).toBe(
      "£250 your 5% contribution + £150 employer 3% contribution + £100 direct pot payments = £500 going in each month.",
    );

    // Rate share (for Home's PensionWidget when potInStrip is true)
    const rateShare = buildPensionRateShareWorking(5, 3);
    expect(formatFigureWorking(rateShare).text).toBe(
      "5% your contribution + 3% employer contribution = 8% of your pay.",
    );
  });

  it("25-27. Home: mortgage balance, Self Assessment tax due (TAX/RATE), home-strip workings", () => {
    const snapshot = new PortfolioSnapshot(
      [
        {
          id: "m1",
          name: "Main mortgage",
          type: "Mortgage",
          balance: -220000,
          ownership: "joint",
          sharePercent: 50,
        },
        { id: "p1", name: "Workplace pension", type: "Pension", balance: 50000 },
        { id: "d1", name: "Credit card", type: "Credit Card", balance: -2000 },
      ],
      [],
    );
    // 25. Mortgage balance (joint 50% of 220,000 = 110,000)
    const mortWorking = buildMortgageBalanceWorking(snapshot)!;
    const mortFmt = expectSumMatches(mortWorking)!;
    expect(mortFmt.text).toBe(
      "£110,000 Main mortgage = £110,000 owed on your mortgages. Joint accounts count your share only.",
    );

    // Consumer debt working
    const consumerWorking = buildConsumerDebtWorking(snapshot)!;
    expectSumMatches(consumerWorking);

    // 26. Self Assessment tax due (TAX/RATE)
    const sa = selectEstimatedTaxDue(
      {
        annualSalary: 50270,
        employmentType: "employed",
        taxRegion: "ENGLAND_NI_WALES",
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
          amount: 10000,
          frequency: "annual",
          date: "2026-06-01",
          endDate: null,
          notes: null,
        },
      ],
      { taxYear: "2026/27" },
    );
    expect(isFigureKnown(sa)).toBe(true);
    if (isFigureKnown(sa)) {
      expect(sa.value.amount).toBeGreaterThan(0);
      expectSumMatches(sa.value.working);
    }

    // Home strip carries workings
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
      expect(strip.first.working).toBeDefined();
      expectSumMatches(strip.first.working!);
    }
    expect(strip.second.kind).toBe("owed");
    if (strip.second.kind === "owed") {
      expect(strip.second.working).toBeDefined();
      expectSumMatches(strip.second.working!);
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
      pensionPot: 50000,
      pensionPotWorking: selectPensionPotsTotal(snapshot).working,
    });
    if (strip2.first.kind === "leftOver") expect(strip2.first.working).toBeDefined();

    // FinancialPicture exposes Home's extra workings
    const pic = buildFinancialPicture(
      {
        profile: {
          annualSalary: 50270,
          employmentType: "employed",
          taxRegion: "ENGLAND_NI_WALES",
          studentLoanPlans: [],
          pensionPercent: 5,
          pensionEmployerPercent: 3,
          isSalarySacrifice: false,
          monthlyTakeHome: null,
        },
        netWorthBasis: { countProperty: true, countStudentLoan: false },
        accounts: [
          { id: "m1", name: "Main mortgage", type: "Mortgage", balance: -110000 },
          { id: "p1", name: "Workplace pension", type: "Pension", balance: 50000 },
          { id: "d1", name: "Card", type: "Credit Card", balance: -2000 },
          {
            id: "isa",
            name: "Cash ISA",
            type: "Saving",
            accountSubtype: "cash_isa",
            balance: 10000,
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
    expect(pic.mortgageBalanceWorking).toBeDefined();
    expect(pic.consumerDebtWorking).toBeDefined();
    expect(pic.isaAllowanceWorking).toBeDefined();
  });

  it("property: all random net worth and budget sum workings obey sum(parts) ≈ total", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 500_000 }),
        fc.integer({ min: 0, max: 300_000 }),
        fc.integer({ min: 100, max: 10_000 }),
        fc.integer({ min: 50, max: 8_000 }),
        fc.integer({ min: 50, max: 3_000 }),
        (cash, loan, salary, rent, dining) => {
          const snap = new PortfolioSnapshot(
            [
              { id: "c", name: "Cash", type: "Current", balance: cash },
              { id: "l", name: "Loan", type: "Loan", balance: -loan },
            ],
            [],
          );
          const nw = selectNetWorth(snap, { countProperty: true, countStudentLoan: false });
          expectSumMatches(nw.workings.netWorth);
          expectSumMatches(nw.workings.totalAssets);
          expectSumMatches(nw.workings.totalLiabilities);

          const bt = selectBudgetTotals([
            {
              id: "i",
              category: "income",
              name: "Pay",
              amount: salary,
              frequency: "monthly",
              isIncome: true,
              isEssential: false,
            },
            {
              id: "r",
              category: "housing",
              name: "Rent",
              amount: rent,
              frequency: "monthly",
              isIncome: false,
              isEssential: true,
            },
            {
              id: "d",
              category: "expenses",
              name: "Dining",
              amount: dining,
              frequency: "monthly",
              isIncome: false,
              isEssential: false,
            },
          ]);
          if (isFigureKnown(bt)) {
            expectSumMatches(bt.value.workings.surplus!);
            if (bt.value.workings.shortfall) {
              expectSumMatches(bt.value.workings.shortfall);
            }
            expectSumMatches(bt.value.workings.income!);
            expectSumMatches(bt.value.workings.goingOut);
            expectSumMatches(bt.value.workings.outgoings);
          }
        },
      ),
    );
  });
});
