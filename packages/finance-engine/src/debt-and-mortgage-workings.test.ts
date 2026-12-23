// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { buildDebtFreeDateWorking, buildDebtMinimumsWorking } from "./debt-payoff.js";
import {
  buildMortgageBalanceWorking,
  calculateLtvMilestones,
  calculateMortgageCostSummary,
  calculateMortgagePayment,
  simulateMortgageOverpayment,
} from "./mortgage.js";
import { PortfolioSnapshot } from "./portfolio.js";

const REVERT_RATE = expect.stringMatching(/24\.9% APR/);
const ESTIMATE = expect.stringMatching(/estimate is used/);

describe("the working for the debt-free date", () => {
  const dated = { debtFreeDate: "March 2029" };
  const input = {
    outcome: dated,
    monthlyMinimumTotal: 250,
    promoRevertAssumed: false,
    minimumEstimated: false,
  };

  it("gives the date, and the monthly payments behind it", () => {
    const working = buildDebtFreeDateWorking(input);
    expect(working).toMatchObject({
      kind: "formula",
      sentence: expect.stringContaining("£250 a month"),
      lines: [{ amount: "£250" }],
      result: { label: "Estimated debt-free by", amount: "March 2029" },
    });
    expect(working.kind === "formula" && working.layoutNotes).toHaveLength(1);
    expect(working.notes).toBeUndefined();
  });

  it.each([
    ["BALANCE_GROWING", "Not within 30 years", /£250 a month.*at least as much as the payments/],
    ["MAX_MONTHS_REACHED", "Not within 30 years", /£250 a month.*coming down/],
    ["APR_UNKNOWN", "No estimate", /no APR saved/],
  ] as const)("says why there is no date: %s", (noDateReason, amount, sentence) => {
    const working = buildDebtFreeDateWorking({ ...input, outcome: { noDateReason } });
    expect(working).toMatchObject({
      kind: "formula",
      sentence: expect.stringMatching(sentence),
      lines: [{ amount: "£250" }],
      result: { label: "Debt-free date", amount },
    });
    expect(working.kind === "formula" && working.layoutNotes).toHaveLength(1);
    expect(working.notes).toBeUndefined();
  });

  it.each([
    ["a revert rate", { promoRevertAssumed: true }, [REVERT_RATE]],
    ["a minimum payment", { minimumEstimated: true }, [ESTIMATE]],
    ["both", { promoRevertAssumed: true, minimumEstimated: true }, [REVERT_RATE, ESTIMATE]],
  ])("notes what is assumed for %s, with a date or without", (_name, over, notes) => {
    for (const outcome of [dated, { noDateReason: "BALANCE_GROWING" as const }]) {
      const working = buildDebtFreeDateWorking({ ...input, ...over, outcome });
      expect(working.notes).toEqual(notes);
      expect(working.kind === "formula" && working.layoutNotes?.slice(1)).toEqual(notes);
    }
  });

  it("leaves out the assumed revert rate when an APR is missing, as no schedule is shown", () => {
    const working = buildDebtFreeDateWorking({
      outcome: { noDateReason: "APR_UNKNOWN" },
      monthlyMinimumTotal: 250,
      promoRevertAssumed: true,
      minimumEstimated: true,
    });
    expect(working.notes).toEqual([ESTIMATE]);
    expect(working.kind === "formula" && working.layoutNotes?.slice(1)).toEqual([ESTIMATE]);
  });
});

describe("the working for paying each month", () => {
  const loan = { id: "loan", name: "Loan", minimumPayment: 200, minimumPaymentGbp: 200 };
  const card = {
    id: "card",
    name: "Card",
    minimumPayment: 38,
    minimumPaymentGbp: 38,
    minimumPaymentEstimated: true,
  };

  it("lists each debt and marks the estimated ones", () => {
    const working = buildDebtMinimumsWorking({
      debts: [loan, card],
      monthlyMinimumTotal: 238,
      minimumEstimated: true,
    });
    expect(working).toMatchObject({
      kind: "sum",
      total: 238,
      parts: [
        { labelKey: "loan", label: "Loan", sign: "+", amount: 200 },
        { labelKey: "card", label: "Card (estimated)", sign: "+", amount: 38 },
      ],
      notes: [ESTIMATE],
    });
  });

  it("has no note when every payment is saved", () => {
    const working = buildDebtMinimumsWorking({
      debts: [loan],
      monthlyMinimumTotal: 200,
      minimumEstimated: false,
    });
    expect(working.notes).toBeUndefined();
  });
});

const working = (accounts: ConstructorParameters<typeof PortfolioSnapshot>[0]) =>
  buildMortgageBalanceWorking(new PortfolioSnapshot(accounts));

describe("the working for what is owed on mortgages", () => {
  const mortgage = { id: "m1", name: "Home", type: "Mortgage", balance: -200_000 };
  const joint = {
    id: "m2",
    name: "Flat",
    type: "Mortgage",
    balance: -100_000,
    ownership: "joint" as const,
    sharePercent: 50,
  };

  it("adds each mortgage at the person's share, and says so when any is joint", () => {
    // 200,000 + half of 100,000 = 250,000.
    const both = working([mortgage, joint]);
    expect(both).toMatchObject({
      kind: "sum",
      total: 250_000,
      parts: [
        { labelKey: "m1", label: "Home", sign: "+", amount: 200_000 },
        { labelKey: "m2", label: "Flat", sign: "+", amount: 50_000 },
      ],
      notes: [expect.stringMatching(/your share/)],
    });
    expect(working([mortgage])?.notes).toBeUndefined();
  });

  it("is nothing with no mortgage, or one that is paid off", () => {
    expect(working([])).toBeNull();
    expect(working([{ ...mortgage, balance: 0 }])).toBeNull();
  });
});

describe("mortgage figures at their edges", () => {
  it("gives no monthly target without a fix end date, or for a band already reached", () => {
    const today = new Date("2026-12-01T00:00:00Z");
    // 160,000 on 200,000 is 80%: 85 and 80 are reached, 75 needs 10,000 less.
    const noDate = calculateLtvMilestones(200_000, 160_000, undefined, today);
    expect(noDate.map((m) => m.requiredMonthlyOverpaymentBeforeFixGbp)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    const dated = calculateLtvMilestones(200_000, 160_000, "2027-10-01", today);
    expect(dated.map((m) => m.isAchieved)).toEqual([true, true, false, false]);
    // 304 days / 30.4375 = 9.99, so 10 months: 10,000 / 10 and 40,000 / 10.
    expect(dated.map((m) => m.requiredMonthlyOverpaymentBeforeFixGbp)).toEqual([
      undefined,
      undefined,
      1000,
      4000,
    ]);
  });

  it("treats a mortgage as repayment unless told otherwise", () => {
    // 120,000 at 6% over 10 years, 0.5% a month: 120,000 x 0.005 / (1 - 1.005^-120) = 1,332.25.
    expect(calculateMortgagePayment(120_000, 6, 10)).toBeCloseTo(1332.25, 2);
    // Interest only: 120,000 x 0.005 = 600.
    expect(calculateMortgagePayment(120_000, 6, 10, "interest-only")).toBeCloseTo(600, 8);
    expect(calculateMortgagePayment(-120_000, 6, 10, "interest-only")).toBe(0);
    // 1,332.246 x 120 = 159,869.52, less the 120,000 borrowed.
    expect(calculateMortgageCostSummary(120_000, 6, 10)?.totalInterest).toBeCloseTo(39_869.5, 0);
  });

  it("keeps an interest-only balance level, and clears it only by overpaying", () => {
    // 12,000 at 6% for 2 years, 1,000 a month over: cleared after 12 of the 24 months.
    const result = simulateMortgageOverpayment({
      loanAmount: 12_000,
      annualRatePct: 6,
      termYears: 2,
      overpayment: 1000,
      mortgageType: "interest-only",
    });
    expect(result?.standardBalances).toHaveLength(25);
    expect(new Set(result?.standardBalances)).toEqual(new Set([12_000]));
    expect(result).toMatchObject({ newTermMonths: 12, monthsSaved: 12, principalReduced: 12_000 });
    // Interest without overpaying: 12,000 x 0.005 x 24 = 1,440. With it, on 12,000 down to
    // 1,000 in steps of 1,000: 78,000 x 0.005 = 390.
    expect(result?.standardTotalInterest).toBeCloseTo(1440, 6);
    expect(result?.overpayTotalInterest).toBeCloseTo(390, 6);
  });
});
