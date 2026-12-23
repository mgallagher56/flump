import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  percentFractionDigits,
  SECTION24_TOOL_EXAMPLE,
  SECTION24_TOOL_LIMITS,
  SECTION24_TOOL_OWNERSHIP_PERCENT,
  section24Tool,
  STUDENT_LOAN_TOOL_EXAMPLE,
  STUDENT_LOAN_TOOL_LIMITS,
  studentLoanTool,
  TAX_TRAP_CHILDCARE_LIMIT,
  TAX_TRAP_EXAMPLE,
  TAX_TRAP_LIMITS,
  TAX_TRAP_NEXT_POUNDS,
  taxTrapContributionMax,
  taxTrapHeadline,
  taxTrapTool,
} from "./calculator-tools-tax.js";
import { SUPPORTED_UK_TAX_YEARS } from "./types.js";

const TODAY = new Date("2026-12-04T12:00:00Z");
const AFTER_LATEST = new Date("2028-06-01T12:00:00Z");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(TODAY);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("percentFractionDigits", () => {
  it("shows a decimal place only for a percentage that is not whole", () => {
    expect(percentFractionDigits(0)).toBe(0);
    expect(percentFractionDigits(62)).toBe(0);
    expect(percentFractionDigits(62.5)).toBe(1);
  });
});

describe("studentLoanTool", () => {
  it("keeps web's limits and example", () => {
    expect(STUDENT_LOAN_TOOL_LIMITS).toEqual({
      salary: { min: 0, max: 200_000, step: 500 },
      balance: { min: 0, max: 150_000, step: 500 },
    });
    expect(STUDENT_LOAN_TOOL_EXAMPLE).toEqual({ plan: "plan2", salary: 38_000, balance: 45_000 });
  });

  it("works out the example as written off", () => {
    // Plan 2, 2026/27: 9% above £29,385. (38,000 - 29,385) x 0.09 = £775.35 a year, 775.35 / 12
    // = £64.61 a month. Interest 4.1 + 3 x 8,615 / 23,500 = 5.2%: £2,340 a year on £45,000, more
    // than is repaid, so the balance is written off after Plan 2's 30 years.
    expect(
      studentLoanTool({ plan: "plan2", salary: 38_000, balance: 45_000, taxYear: "2026/27" }),
    ).toEqual({
      inputs: { plan: "plan2", salary: 38_000, balance: 45_000 },
      state: {
        kind: "estimate",
        outcome: "writtenOff",
        writeOffYears: 30,
        monthlyRepayment: 64.61,
        annualRepayment: 775.35,
        threshold: 29_385,
        ratePercent: 9,
        interestPercent: 5.2,
      },
    });
  });

  it("says repaid when repayments clear the balance first", () => {
    // (90,000 - 29,385) x 0.09 = £5,455.35 a year (£454.61 a month). At 6%, £8,000
    // gains £480 in a year, so the second year of repayments clears it: repaid.
    const tool = studentLoanTool({
      plan: "plan2",
      salary: 90_000,
      balance: 8000,
      taxYear: "2026/27",
    });
    expect(tool.state).toMatchObject({
      kind: "estimate",
      outcome: "repaid",
      monthlyRepayment: 454.61,
      annualRepayment: 5455.35,
    });
  });

  it("rounds the postgraduate rate to a whole 6%", () => {
    // Postgraduate, 2026/27: 6% above £21,000. (38,000 - 21,000) x 0.06 = £1,020 a year, £85 a month.
    expect(
      studentLoanTool({ plan: "postgrad", salary: 38_000, balance: 45_000, taxYear: "2026/27" })
        .state,
    ).toMatchObject({
      kind: "estimate",
      ratePercent: 6,
      annualRepayment: 1020,
      monthlyRepayment: 85,
    });
  });

  it("says nothing is owed when the balance is 0 or below", () => {
    const tool = studentLoanTool({ plan: "plan2", salary: -5, balance: -1, taxYear: "2026/27" });
    expect(tool.inputs).toEqual({ plan: "plan2", salary: 0, balance: 0 });
    expect(tool.state).toMatchObject({ kind: "estimate", outcome: "nothingOwed" });
  });

  it("shows the engine's line, never £0, when no repayment is due or the plan is refused", () => {
    expect(
      studentLoanTool({ plan: "plan5", salary: 60_000, balance: 45_000, taxYear: "2025/26" }).state,
    ).toEqual({
      kind: "notice",
      notice: "No Plan 5 repayments were due in the 2025 to 2026 tax year.",
    });
    expect(
      studentLoanTool({ plan: "plan1", salary: 38_000, balance: 45_000, taxYear: "2027/28" }).state,
    ).toEqual({
      kind: "notice",
      notice:
        "The 2027/28 repayment threshold for this student loan plan is not published yet, so there is no estimate for this year.",
    });
  });
});

describe("section24Tool", () => {
  it("keeps web's limits, example and the sole-owner share", () => {
    expect(SECTION24_TOOL_LIMITS).toEqual({
      rentalIncome: { min: 0, max: 100_000, step: 500 },
      mortgageInterest: { min: 0, max: 50_000, step: 250 },
      otherIncome: { min: 0, max: 150_000, step: 500 },
      allowableExpenses: { min: 0, max: 15_000, step: 250 },
      broughtForward: { min: 0, max: 50_000, step: 250 },
    });
    expect(SECTION24_TOOL_EXAMPLE).toEqual({
      rentalIncome: 18_000,
      mortgageInterest: 8000,
      allowableExpenses: 2000,
      otherIncome: 60_000,
      broughtForward: 0,
    });
    expect(SECTION24_TOOL_OWNERSHIP_PERCENT).toBe(100);
  });

  it("works out the example at the higher rate less the 20% credit", () => {
    // 2026/27, England. Profit 18,000 - 2,000 = £16,000, all above the £50,270 higher rate line
    // with £60,000 of other income: 16,000 x 40% = £6,400. Credit: 20% of the £8,000 interest =
    // £1,600. Tax £4,800; cash left 18,000 - 2,000 - 8,000 - 4,800 = £3,200; 4,800 / 16,000 = 30%.
    expect(section24Tool(SECTION24_TOOL_EXAMPLE)).toMatchObject({
      tax: 4800,
      cashLeft: 3200,
      effectiveTaxRate: 30,
      carriedForward: 0,
      showCarriedForward: false,
    });
  });

  it("uses interest brought forward from earlier years", () => {
    // The credit is 20% of the lowest of the interest (8,000 + 4,000 = 12,000), the profit
    // (16,000) and income above the Personal Allowance (76,000 - 12,570 = 63,430): 20% x 12,000 =
    // £2,400. Tax 6,400 - 2,400 = £4,000; cash left 18,000 - 2,000 - 8,000 - 4,000 = £4,000.
    expect(section24Tool({ ...SECTION24_TOOL_EXAMPLE, broughtForward: 4000 })).toMatchObject({
      tax: 4000,
      cashLeft: 4000,
    });
  });

  it("carries forward interest it cannot use, and shows a cash loss", () => {
    // No other income: profit £16,000, taxable 16,000 - 12,570 = £3,430, tax 3,430 x 20% = £686.
    // The credit is 20% of the lowest of £40,000 interest, £16,000 profit and £3,430: £686, so
    // tax is £0 and 40,000 - 3,430 = £36,570 carries forward. Cash 18,000 - 2,000 - 40,000 = -£24,000.
    expect(
      section24Tool({ ...SECTION24_TOOL_EXAMPLE, mortgageInterest: 40_000, otherIncome: 0 }),
    ).toMatchObject({
      tax: 0,
      cashLeft: -24_000,
      carriedForward: 36_570,
      showCarriedForward: true,
    });
  });

  it("floors a negative or empty entry at 0", () => {
    const tool = section24Tool({
      rentalIncome: null,
      mortgageInterest: -1,
      allowableExpenses: -20,
      otherIncome: null,
      broughtForward: -5,
    });
    expect(tool.inputs).toEqual({
      rentalIncome: 0,
      mortgageInterest: 0,
      allowableExpenses: 0,
      otherIncome: 0,
      broughtForward: 0,
    });
    expect(tool).toMatchObject({
      tax: 0,
      cashLeft: 0,
      carriedForward: 0,
      showCarriedForward: false,
    });
  });
});

describe("taxTrapTool: limits and the contribution cap", () => {
  it("keeps web's limits, example, the £100,000 childcare line and the next £1,000", () => {
    expect(TAX_TRAP_LIMITS).toEqual({
      grossIncome: { min: 0, max: 200_000, step: 500 },
      contribution: { min: 0, max: 60_000, step: 500 },
      taxableBenefits: { min: 0, max: 30_000, step: 100 },
      giftAid: { min: 0, max: 20_000, step: 50 },
    });
    expect(TAX_TRAP_EXAMPLE).toEqual({
      grossIncome: 115_000,
      contribution: 10_000,
      region: "ENGLAND_NI_WALES",
    });
    expect(TAX_TRAP_CHILDCARE_LIMIT).toBe(100_000);
    expect(TAX_TRAP_NEXT_POUNDS).toBe(1000);
  });

  it("holds the contribution at the pay or £60,000, whichever is lower", () => {
    expect(taxTrapContributionMax(-5)).toBe(0);
    expect(taxTrapContributionMax(40_000)).toBe(40_000);
    expect(taxTrapContributionMax(60_000)).toBe(60_000);
    expect(taxTrapContributionMax(100_000)).toBe(60_000);
    const tool = taxTrapTool({
      grossIncome: 40_000,
      contribution: 60_000,
      region: "ENGLAND_NI_WALES",
      taxYear: "2026/27",
    });
    expect(tool.maxContribution).toBe(40_000);
    expect(tool.sacrifice).toBe(40_000);
  });
});

describe("taxTrapHeadline", () => {
  it("needs a contribution and a fall of at least 50p to call take-home a reduction", () => {
    expect(taxTrapHeadline(100, -0.5, -0.5)).toEqual({
      takeHome: { down: true, amount: 0.5 },
      taxAndNi: { down: true, amount: 0.5 },
    });
    expect(taxTrapHeadline(100, -0.49, -0.49)).toEqual({
      takeHome: { down: false, amount: 0 },
      taxAndNi: { down: false, amount: 0.49 },
    });
    expect(taxTrapHeadline(0, -3, 0.2)).toEqual({
      takeHome: { down: false, amount: 0 },
      taxAndNi: { down: false, amount: 0.2 },
    });
  });
});

describe("taxTrapTool: figures", () => {
  it("works out the example inside the taper", () => {
    // 2026/27, England. Before: adjusted net income £115,000, allowance 12,570 - (15,000 / 2) =
    // £5,070, taxable £109,930: 37,700 x 20% + 72,230 x 40% = 7,540 + 28,892 = £36,432.
    // With £10,000 sacrificed: £105,000, allowance 12,570 - 2,500 = £10,070, taxable £94,930:
    // 7,540 + 57,230 x 40% = £30,432, so tax falls £6,000. NI falls 2% x 10,000 = £200. Tax and
    // NI down £6,200; take-home down 10,000 - 6,200 = £3,800; the whole £10,000 reaches the pension.
    const tool = taxTrapTool({ ...TAX_TRAP_EXAMPLE, taxYear: "2026/27" });
    expect(tool.change.before.personalAllowance).toBe(5070);
    expect(tool.change.after.personalAllowance).toBe(10_070);
    expect(tool.takeHome).toEqual({ down: true, amount: 3800 });
    expect(tool.taxAndNi).toEqual({ down: true, amount: 6200 });
    expect(tool.announcement).toEqual({
      contribution: 10_000,
      takeHomeChange: 3800,
      reachesPension: 10_000,
    });
    // The taper runs from £100,000 to 100,000 + 2 x 12,570 = £125,140.
    expect(tool.taperStart).toBe(100_000);
    expect(tool.taperEnd).toBe(125_140);
    expect(tool.childcareOver).toBe(true);
    expect(tool.hasContribution).toBe(true);
    expect(tool.refusal).toBeNull();
    expect(tool.unverified).toBe(false);
  });

  it("works out the next £1,000 before and with the contribution", () => {
    // Before, at £115,000: 40% tax, 20% more as £500 of allowance goes (500 x 40%), 2% NI = 62%.
    // With £20,000 sacrificed, adjusted net income is £95,000, below the taper: 40% + 2% = 42%.
    const tool = taxTrapTool({ ...TAX_TRAP_EXAMPLE, contribution: 20_000, taxYear: "2026/27" });
    expect(tool.nextBefore.effectiveMarginalRatePct).toBe(62);
    expect(tool.nextAfter.effectiveMarginalRatePct).toBe(42);
  });

  it("puts exactly £100,000 on the right side of the childcare line", () => {
    // 110,000 - 10,000 = £100,000: not over. 110,000 - 9,990 = £100,010: over.
    const at = taxTrapTool({
      grossIncome: 110_000,
      contribution: 10_000,
      region: "ENGLAND_NI_WALES",
      taxYear: "2026/27",
    });
    expect(at.change.after.adjustedNetIncome).toBe(100_000);
    expect(at.childcareOver).toBe(false);
    const over = taxTrapTool({
      grossIncome: 110_000,
      contribution: 9990,
      region: "ENGLAND_NI_WALES",
      taxYear: "2026/27",
    });
    expect(over.childcareOver).toBe(true);
  });

  it("announces nothing and shows no reduction with no contribution", () => {
    const tool = taxTrapTool({ ...TAX_TRAP_EXAMPLE, contribution: null, taxYear: "2026/27" });
    expect(tool).toMatchObject({
      sacrifice: 0,
      hasContribution: false,
      announcement: null,
      takeHome: { down: false, amount: 0 },
      taxAndNi: { down: false, amount: 0 },
    });
  });

  it("refuses Scotland in a year with no Scottish rates, and works the rest on the UK bands", () => {
    const tool = taxTrapTool({ ...TAX_TRAP_EXAMPLE, region: "SCOTLAND", taxYear: "2027/28" });
    expect(tool.refusal?.notice).toBe(
      "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
    );
    expect(tool.inputs.region).toBe("SCOTLAND");
    expect(tool.change.before.region).toBe("ENGLAND_NI_WALES");
    expect(tool.change.before.grossPay).toBe(115_000);
    expect(
      taxTrapTool({ ...TAX_TRAP_EXAMPLE, region: "SCOTLAND", taxYear: "2026/27" }).refusal,
    ).toBeNull();
  });
});

describe("taxTrapTool and the April 2029 limit on salary sacrifice", () => {
  it("must apply the limit before 2029/30 rates go in", () => {
    // Fails when 2029/30 is added: do the TODO above taxTrapTool first, then remove this test.
    expect(SUPPORTED_UK_TAX_YEARS).not.toContain("2029/30");
  });
});

describe("taxTrapTool: taxable benefits and Gift Aid", () => {
  const WITH_BOTH = {
    ...TAX_TRAP_EXAMPLE,
    taxableBenefits: 5000,
    giftAid: 800,
    taxYear: "2026/27",
  } as const;

  it("counts both in adjusted net income and tax, and neither in NI or take-home pay", () => {
    // 2026/27, England. £800 of Gift Aid is 800 x 1.25 = £1,000 with basic rate tax.
    // Before: adjusted net income 115,000 + 5,000 - 1,000 = £119,000, allowance 12,570 - 9,500 =
    // £3,070. Gift Aid does not lower taxable income: 120,000 - 3,070 = £116,930. It raises the
    // basic rate limit to 38,700: 7,740 + 78,230 x 40% (31,292) = £39,032.
    // NI on the £115,000 of cash pay: 37,700 x 8% (3,016) + 64,730 x 2% (1,294.60) = £4,310.60.
    // Take-home: 115,000 - 39,032 - 4,310.60 = £71,657.40 (the £5,000 is not cash).
    const { change, inputs } = taxTrapTool(WITH_BOTH);
    expect(inputs).toMatchObject({ taxableBenefits: 5000, giftAid: 800 });
    expect(change.before).toMatchObject({
      grossPay: 115_000,
      adjustedNetIncome: 119_000,
      personalAllowance: 3070,
      taxableIncome: 116_930,
      incomeTax: 39_032,
      nationalInsurance: 4310.6,
      takeHome: 71_657.4,
    });
    // With £10,000 sacrificed: adjusted net income £109,000, allowance £8,070, taxable £101,930:
    // 7,740 + 63,230 x 40% (25,292) = £33,032. NI: 3,016 + 54,730 x 2% (1,094.60) = £4,110.60.
    // Take-home: 105,000 - 33,032 - 4,110.60 = £67,857.40.
    expect(change.after).toMatchObject({
      adjustedNetIncome: 109_000,
      personalAllowance: 8070,
      taxableIncome: 101_930,
      incomeTax: 33_032,
      nationalInsurance: 4110.6,
      takeHome: 67_857.4,
    });
  });

  it("raises the Scottish limits from the basic rate up by the Gift Aid", () => {
    // 2026/27, Scotland, no contribution: taxable £116,930 as above. The £1,000 raises every limit
    // from the 20% band up: 3,967 at 19% (753.73), to 17,956 at 20% (13,989: 2,797.80), to 32,092
    // at 21% (14,136: 2,968.56), to 63,430 at 42% (31,338: 13,161.96), the rest at 45% (53,500:
    // 24,075). Together £43,757.05. Take-home: 115,000 - 43,757.05 - 4,310.60 = £66,932.35.
    const { change } = taxTrapTool({ ...WITH_BOTH, contribution: 0, region: "SCOTLAND" });
    expect(change.before.incomeTax).toBe(43_757.05);
    expect(change.before.takeHome).toBe(66_932.35);
  });

  it("reads a blank or negative figure as none", () => {
    const plain = taxTrapTool({ ...TAX_TRAP_EXAMPLE, taxYear: "2026/27" });
    const blank = taxTrapTool({
      ...TAX_TRAP_EXAMPLE,
      taxableBenefits: null,
      giftAid: -100,
      taxYear: "2026/27",
    });
    expect(blank).toEqual(plain);
    expect(plain.inputs).toMatchObject({ taxableBenefits: 0, giftAid: 0 });
  });

  it("gives the year's Gift Aid gross-up and annual allowance for the working", () => {
    expect(taxTrapTool(WITH_BOTH)).toMatchObject({
      giftAidGrossUp: 1.25,
      pensionAnnualAllowance: 60_000,
    });
  });
});

const at = (grossIncome: number, more: { taxableBenefits?: number; giftAid?: number } = {}) =>
  taxTrapTool({
    grossIncome,
    contribution: 10_000,
    region: "ENGLAND_NI_WALES",
    taxYear: "2026/27",
    ...more,
  });

describe("taxTrapTool: the contribution where adjusted net income is £100,000", () => {
  it("gives the pounds, the share of pay rounded up and the whole drop in take-home pay", () => {
    // Adjusted net income £119,000, so £19,000: 19,000 / 115,000 = 16.52%, up to 16.6%.
    // Allowance £12,570, taxable 101,000 - 12,570 = £88,430: 7,740 + 49,730 x 40% (19,892) =
    // £27,632. NI: 3,016 + 45,730 x 2% (914.60) = £3,930.60. Take-home 96,000 - 27,632 -
    // 3,930.60 = £64,437.40, which is 71,657.40 - 64,437.40 = £7,220 below no contribution, not
    // below the £10,000 typed.
    const tool = at(115_000, { taxableBenefits: 5000, giftAid: 800 });
    expect(tool.reach).toEqual({
      kind: "estimate",
      contribution: 19_000,
      sharePercent: 16.6,
      takeHomeReduction: 7220,
    });
    // 10,000 / 115,000 = 8.696%, to the nearest tenth.
    expect(tool.contributionSharePercent).toBe(8.7);
  });

  it("does not round up a share that is exact", () => {
    // 25,000 / 125,000 = 20%.
    expect(at(125_000).reach).toMatchObject({ contribution: 25_000, sharePercent: 20 });
  });

  it("rounds a part pound up, so the line is reached", () => {
    // Gift Aid of £1 is £1.25: 110,000 - 1.25 - 100,000 = £9,998.75, up to £9,999.
    expect(at(110_000, { giftAid: 1 }).reach).toMatchObject({ contribution: 9999 });
  });

  it("gives none at £100,000 or below", () => {
    expect(at(100_000).reach).toEqual({ kind: "notAbove", adjustedNetIncome: 100_000 });
    expect(at(100_001).reach).toMatchObject({ kind: "estimate", contribution: 1 });
    // £800 of Gift Aid brings £101,000 to £100,000.
    expect(at(101_000, { giftAid: 800 }).reach.kind).toBe("notAbove");
    expect(at(0).reach).toEqual({ kind: "notAbove", adjustedNetIncome: 0 });
    expect(at(0).contributionSharePercent).toBe(0);
  });

  it("says when it would take more than the £60,000 the calculator holds", () => {
    expect(at(160_000).reach).toMatchObject({ kind: "estimate", contribution: 60_000 });
    expect(at(160_001).reach).toEqual({ kind: "overLimit", maxContribution: 60_000 });
  });
});

describe("taxTrapTool: the year and the rates banner", () => {
  it("uses today's year for an unknown one, with no banner", () => {
    const tool = taxTrapTool({ ...TAX_TRAP_EXAMPLE, taxYear: "1999/00" });
    expect(tool.year).toBe("2026/27");
    expect(tool.banner).toEqual({
      show: false,
      isFallback: false,
      kind: undefined,
      calendarYear: "2026/27",
    });
  });

  it("names a provisional year when one is chosen", () => {
    const tool = taxTrapTool({ ...TAX_TRAP_EXAMPLE, taxYear: "2027/28" });
    expect(tool.banner).toEqual({
      show: true,
      isFallback: false,
      kind: "provisional",
      calendarYear: "2027/28",
    });
    // 2027/28 is provisional, not signed off, so the figures are an unverified estimate.
    expect(tool.unverified).toBe(true);
  });

  it("shows the fallback banner only for the year standing in for today's", () => {
    // 1 June 2028 is in 2028/29, which has no rates; 2027/28 stands in.
    const standIn = taxTrapTool({ ...TAX_TRAP_EXAMPLE, now: AFTER_LATEST });
    expect(standIn.year).toBe("2027/28");
    expect(standIn.banner).toEqual({
      show: true,
      isFallback: true,
      kind: undefined,
      calendarYear: "2028/29",
    });
    const chosen = taxTrapTool({ ...TAX_TRAP_EXAMPLE, now: AFTER_LATEST, taxYear: "2026/27" });
    expect(chosen.banner).toMatchObject({ show: false, isFallback: false });
  });
});

describe("taxTrapTool when tax on benefits is more than the pay", () => {
  it("gives one line, never take-home pay below £0", () => {
    // 30,000 of benefits on no pay: (30,000 - 12,570) x 20% = 3,486 of tax and nothing to take it from.
    expect(at(0, { taxableBenefits: 30_000 }).refusal?.notice).toMatch(
      /^With these benefits, Income Tax/,
    );
    // 10,000 pay less the 10,000 contribution leaves nothing for the same tax.
    expect(at(10_000, { taxableBenefits: 30_000 }).refusal).not.toBeNull();
    expect(at(115_000, { taxableBenefits: 30_000 }).refusal).toBeNull();
  });

  it("still gives an estimate when the pay left is exactly £0", () => {
    // 40,000 all sacrificed; the 5,000 of benefits is under the 12,570 allowance, so no tax.
    const tool = taxTrapTool({
      ...TAX_TRAP_EXAMPLE,
      grossIncome: 40_000,
      contribution: 40_000,
      taxableBenefits: 5000,
      taxYear: "2026/27",
    });
    expect(tool.change.after.takeHome).toBe(0);
    expect(tool.refusal).toBeNull();
  });

  it("marks the estimate when only one side rests on an unsigned rule", () => {
    // 2021/22's allowance taper is not signed off. 110,000 uses it; 90,000 does not.
    const tool = taxTrapTool({
      ...TAX_TRAP_EXAMPLE,
      grossIncome: 110_000,
      contribution: 20_000,
      taxYear: "2021/22",
    });
    expect(tool.change.before.isUnverifiedEstimate).toBe(true);
    expect(tool.change.after.isUnverifiedEstimate).toBe(false);
    expect(tool.unverified).toBe(true);
  });
});
