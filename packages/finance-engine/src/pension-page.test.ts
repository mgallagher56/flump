// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  contributionChangeYearly,
  contributionInputMax,
  contributionMonthlyHint,
  contributionPercentHint,
  contributionPotChange,
  contributionRateText,
  contributionSliderHelper,
  ownContributionHelper,
  ownMonthlyPaymentFor,
  ownPensionZoneSummary,
  ownTaxTrapContributionSentence,
  pensionDetailsSaveBody,
  pensionPagePots,
  pensionProfileFacts,
  pensionRulesLines,
  pensionZoneSummary,
  potPaymentsMonthly,
  savedContributionFacts,
  savedPensionRate,
  selectContributionChange,
  selectOwnContributionChange,
  selectPensionPage,
  selectPensionPageFromRows,
  selectPensionTaxTrap,
  taxTrapContributionSentence,
  trapContributionPercent,
} from "./pension-page.js";
import type { ProfileFacts } from "./picture/input.js";

/**
 * The Pension page's sums and rules (E12 S12). Every expected value is worked out by hand beside
 * it. Web's characterisation tests (`PensionContainer.characterisation.test.tsx`) pin the same
 * page through web's code.
 */

const TODAY = new Date("2026-12-04T12:00:00Z");
const pounds = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;

describe("the contribution phrases", () => {
  it("the percentage hint, the monthly hint, the helper and the rate text", () => {
    expect(contributionPercentHint(5.125)).toBe("5.13% of salary");
    expect(contributionPercentHint(undefined)).toBeUndefined();
    expect(contributionMonthlyHint(Number.NaN, pounds)).toBeUndefined();
    expect(contributionSliderHelper(386.67, true, pounds)).toBe(
      "About £387 a month. Edited. Not saved.",
    );
    expect(contributionSliderHelper(undefined, false, pounds)).toBeUndefined();
    expect(contributionRateText(8, 386.67, pounds)).toBe("8% of salary, about £387 a month");
    expect(contributionRateText(8, Number.NaN, pounds)).toBe("8% of salary");
    expect(contributionRateText(0.5, 20, pounds)).toBe("0.5% of salary, about £20 a month");
  });

  it("the input's ceiling: 40%, or a higher saved rate", () => {
    expect(contributionInputMax(39.5)).toBe(40);
    expect(contributionInputMax(40)).toBe(40);
    expect(contributionInputMax(45)).toBe(45);
  });
});

describe("the pots", () => {
  it("whole balance (a pension is not shared), current unless marked past, a past pot's payment not counted", () => {
    // A pension is held by one person, so a joint mark at 50% still reads the whole 10,000. The past pot's 75 is dropped; the current pot's "200" reads 200.
    const pots = pensionPagePots(
      [
        {
          id: "a",
          type: "Pension",
          balance: 10_000,
          ownership: "joint",
          sharePercent: 50,
          interestRate: "5",
        },
        { id: "b", type: "Pension", balance: 40_000, monthlyContribution: 75, isCurrent: false },
        { id: "c", type: "Pension", balance: 1000, monthlyContribution: "200", isCurrent: true },
        { type: "Pension", balance: "300" },
        { id: "s", type: "Saving", balance: 1 },
      ],
      [],
    );
    expect(
      pots.map((p) => [p.balance, p.interestRate, p.isCurrent, p.monthlyContribution]),
    ).toEqual([
      [10_000, 5, true, 0],
      [40_000, null, false, 0],
      [1000, null, true, 200],
      [300, null, true, 0],
    ]);
    // Payments into current pots: 0 + 200 + 0 = 200; a past pot never counts.
    expect(potPaymentsMonthly(pots)).toBe(200);
    expect(
      potPaymentsMonthly([
        { balance: 0, interestRate: null, isCurrent: false, monthlyContribution: 99 },
      ]),
    ).toBe(0);
  });
});

describe("the saved salary, rates and method", () => {
  it("reads the profile, then the fallback; a rate never answered is Not set", () => {
    const f = savedContributionFacts(
      { annualSalary: null, pensionPercent: 5, isSalarySacrifice: null },
      {
        annualSalary: 40_000,
        pensionEmployerPercent: 3,
        isSalarySacrifice: true,
        employmentType: "employed" as const,
      },
    );
    expect(f).toEqual({
      storedSalary: 40_000,
      hasSalary: true,
      annualSalary: 40_000,
      savedEmployeePercent: 5,
      savedEmployerPercent: 3,
      ratesNotSet: false,
      employeePercent: 5,
      storedSalarySacrifice: true,
      methodSet: true,
      isSalarySacrifice: true,
      isSalarySacrificeEmployerNi: false,
      employmentType: "employed" as const,
    });
  });

  it("nothing answered: no salary, rates and method Not set, 0 where a figure needs one", () => {
    const f = savedContributionFacts(undefined);
    expect(f.storedSalary).toBeNull();
    expect(f.hasSalary).toBe(false);
    expect(f.annualSalary).toBe(0);
    expect(f.savedEmployeePercent).toBeNull();
    expect(f.ratesNotSet).toBe(true);
    expect(f.employeePercent).toBe(0);
    expect(f.methodSet).toBe(false);
    expect(f.isSalarySacrifice).toBe(false);
    expect(f.employmentType).toBeNull();
    // A salary of 0 is no salary; a negative rate is Not set; one rate set is still Not set.
    const g = savedContributionFacts({
      annualSalary: 0,
      pensionPercent: -5,
      pensionEmployerPercent: 3,
    });
    expect(g.hasSalary).toBe(false);
    expect(g.savedEmployeePercent).toBeNull();
    expect(g.ratesNotSet).toBe(true);
    expect(
      savedContributionFacts({ pensionPercent: 5, pensionEmployerPercent: null }).ratesNotSet,
    ).toBe(true);
  });

  it("the take-home facts keep an unanswered rate and method unanswered", () => {
    const profile = {
      annualSalary: 50_000,
      taxRegion: "SCOTLAND" as const,
      employmentType: "employed" as const,
    };
    const fallback = { taxRegion: "WALES" as const, studentLoanPlans: ["PLAN_2"] };
    const facts = savedContributionFacts(profile, fallback);
    const { savedFacts, takeHomeFacts } = pensionProfileFacts(profile, fallback, facts);
    // The profile's region wins; the fallback's plans fill the gap.
    expect(savedFacts.taxRegion).toBe("SCOTLAND");
    expect(savedFacts.studentLoanPlans).toEqual(["PLAN_2"]);
    expect(savedFacts.pensionPercent).toBe(0);
    expect(savedFacts.isSalarySacrifice).toBe(false);
    expect(takeHomeFacts.pensionPercent).toBeNull();
    expect(takeHomeFacts.isSalarySacrifice).toBeNull();
    expect(takeHomeFacts.annualSalary).toBe(50_000);
  });
});

const trap = (over: Partial<Parameters<typeof selectPensionTaxTrap>[0]>) =>
  selectPensionTaxTrap({
    taxRegion: "ENGLAND",
    annualSalary: 112_000,
    employeePercent: 4,
    isSalarySacrifice: true,
    today: TODAY,
    ...over,
  });

describe("the £100,000 line", () => {
  it("inside the taper: the line and the contribution back to it", () => {
    // 112,000 - 4% = 107,520 adjusted net income, 7,520 above 100,000.
    const t = trap({});
    expect(t.knownRegion).toBe("ENGLAND_NI_WALES");
    expect(t.showTrapNote).toBe(true);
    expect(t.analysis.contributionRequiredToEscapeGbp).toBe(7520);
    expect(t.sentence).toBe(
      "Your adjusted net income is above £100,000, where the Personal Allowance reduces.",
    );
    expect(taxTrapContributionSentence(7520, pounds)).toBe(
      "In this estimate, an extra contribution of £7,520 a year brings it back to that line.",
    );
  });

  it("near it, with no region saved: the general line", () => {
    const t = trap({ taxRegion: null, annualSalary: 95_000, employeePercent: 0 });
    expect(t.knownRegion).toBeNull();
    expect(t.showTrapNote).toBe(true);
    expect(t.sentence).toBe(
      "The Personal Allowance reduces when adjusted net income is above £100,000.",
    );
  });

  it("the alert band starts at 90,000 adjusted net income", () => {
    expect(trap({ annualSalary: 90_000, employeePercent: 0 }).showTrapNote).toBe(true);
    expect(trap({ annualSalary: 89_999, employeePercent: 0 }).showTrapNote).toBe(false);
  });

  it("Scotland: its own bands, or the other UK bands in a year with no Scottish rates", () => {
    expect(trap({ taxRegion: "SCOTLAND" }).knownRegion).toBe("SCOTLAND");
    // 2027/28 has no Scottish rates: the line is still worked out, on the other UK bands.
    const refused = trap({ taxRegion: "SCOTLAND", today: new Date("2027-06-01T12:00:00Z") });
    expect(refused.knownRegion).toBe("SCOTLAND");
    expect(refused.analysis.adjustedNetIncome).toBe(107_520);
    expect(refused.analysis.marginalRatePct).toBe(60);
    expect(trap({ taxRegion: "SCOTLAND" }).analysis.marginalRatePct).not.toBe(60);
  });

  it("Model this contribution: up to the next half percent, at most 40%, none without a salary", () => {
    // 4 + 7,520 / 112,000 x 100 = 10.714, 11. 4 + 7,280 / 112,000 x 100 = 10.5 exactly stays.
    expect(trapContributionPercent(4, 112_000, 7520)).toBe(11);
    expect(trapContributionPercent(4, 112_000, 7280)).toBe(10.5);
    expect(trapContributionPercent(4, 112_000, -100)).toBe(4);
    expect(trapContributionPercent(0, 100_000, 60_000)).toBe(40);
    expect(trapContributionPercent(4, 0, 7520)).toBeNull();
  });
});

describe("UK pension rules", () => {
  const base = {
    annualPaidIn: 7540.04,
    methodSet: true,
    isSalarySacrifice: false,
    passEmployerNi: false,
    today: TODAY,
  };
  const last = (o: Partial<typeof base>) => pensionRulesLines({ ...base, ...o }).at(-1);

  it("2026/27: the paid-in line in whole pounds, the year's figures and the method", () => {
    expect(pensionRulesLines(base)).toEqual([
      "At your saved figures, £7,540 a year is paid in.",
      "The standard annual allowance is £60,000 a year.",
      "The tax-free lump sum allowance is £268,275.",
      "The full new State Pension is £12,547.60 a year.",
      "The auto-enrolment minimum is 8% of the pay that counts for your pension. At least 3% of that comes from your employer.",
      "Your details say this is not paid by salary sacrifice.",
    ]);
  });

  it("no paid-in line when unknown; a year before the lump sum allowance has none", () => {
    // 2023/24 (June 2023): annual allowance 60,000, no lump sum allowance, State Pension 10,600.20.
    expect(
      pensionRulesLines({ ...base, annualPaidIn: null, today: new Date("2023-06-01T12:00:00Z") }),
    ).toEqual([
      "The standard annual allowance is £60,000 a year.",
      "The full new State Pension is £10,600.20 a year.",
      "The auto-enrolment minimum is 8% of the pay that counts for your pension. At least 3% of that comes from your employer.",
      "Your details say this is not paid by salary sacrifice.",
    ]);
  });

  it("the method as saved", () => {
    expect(last({ methodSet: false, isSalarySacrifice: true })).toBe(
      "Contribution method: not set in your details.",
    );
    expect(last({ isSalarySacrifice: true })).toBe(
      "Your details say this is paid by salary sacrifice.",
    );
    expect(last({ isSalarySacrifice: true, passEmployerNi: true })).toBe(
      "Your details say this is paid by salary sacrifice and your employer adds its National Insurance.",
    );
    expect(last({ passEmployerNi: true })).toBe(
      "Your details say this is not paid by salary sacrifice.",
    );
  });
});

describe("what a details save sends", () => {
  it("a salary only above 0, rates to two places and never below 0, a blank rate as not set", () => {
    // 5.555 x 100 = 555.5, rounded up to 556: 5.56. 1.005 is 1.00499... in binary; EPSILON lifts it to 1.01.
    expect(
      pensionDetailsSaveBody({
        annualSalary: 0,
        employeePercent: 5.555,
        employerPercent: null,
        isSalarySacrifice: true,
        isSalarySacrificeEmployerNi: true,
        methodChanged: false,
      }),
    ).toEqual({ pensionPercent: 5.56, pensionEmployerPercent: null });
    expect(
      pensionDetailsSaveBody({
        annualSalary: 58_000,
        employeePercent: -2,
        employerPercent: 1.005,
        isSalarySacrifice: false,
        isSalarySacrificeEmployerNi: true,
        methodChanged: true,
      }),
    ).toEqual({
      annualSalary: 58_000,
      pensionPercent: 0,
      pensionEmployerPercent: 1.01,
      isSalarySacrifice: false,
      isSalarySacrificeEmployerNi: false,
    });
    expect(
      pensionDetailsSaveBody({
        annualSalary: null,
        employeePercent: null,
        employerPercent: 3,
        isSalarySacrifice: true,
        isSalarySacrificeEmployerNi: true,
        methodChanged: true,
      }),
    ).toEqual({
      pensionPercent: null,
      pensionEmployerPercent: 3,
      isSalarySacrifice: true,
      isSalarySacrificeEmployerNi: true,
    });
  });
});

const FACTS: ProfileFacts = {
  annualSalary: 58_000,
  employmentType: "employed" as const,
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 8,
  isSalarySacrifice: false,
};

describe("the contribution what-if", () => {
  it("the zone's line and the change a year", () => {
    // 8% of 58,000 / 12 = 386.67, about £387.
    expect(pensionZoneSummary(58_000, 8, 8, false)).toBe(
      "Starting from your contribution of 8% of your £58,000 salary, about £387 a month.",
    );
    expect(pensionZoneSummary(58_000, 8, 10.5, true)).toBe(
      "Your illustration: a contribution of 10.5% instead of 8%.",
    );
    // 58,000 x (10 - 8) / 100 = 1,160; down to 5.5%: -1,450.
    expect(contributionChangeYearly(58_000, 10, 8)).toBe(1160);
    expect(contributionChangeYearly(58_000, 5.5, 8)).toBe(-1450);
  });

  it("8% to 10% by net pay: the monthly figures, the one row and the method", () => {
    // 1,160 more, 40% Income Tax relief (464). Take-home -696 / 12 = -58; pension 1,160 / 12 =
    // 96.67; relief 96.67 - 58 = 38.67.
    const c = selectContributionChange(FACTS, 1160, { now: TODAY });
    expect(c.missing).toEqual([]);
    expect(c.refusalNotice).toBeNull();
    expect(c.isUnverified).toBe(false);
    expect(c.figures?.takeHomeMonthly).toBe(-58);
    expect(c.figures?.pensionMonthly).toBeCloseTo(96.667, 3);
    expect(c.figures?.reliefMonthly).toBeCloseTo(38.667, 3);
    // 96.667 a month x 139.0342 (below).
    expect(c.figures?.potChange).toBeCloseTo(13_439.97, 1);
    expect(c.figures?.rowKeys).toEqual(["incomeTax"]);
    expect(c.figures?.method).toBe("net-pay");
  });

  it("what a change comes to in the pot after 10 years, in today's money", () => {
    // Real growth 1.05 / 1.02 - 1 = 2.94118% a year, 0.241848% a month. 100 at the end of each of
    // 120 months: 100 x (1.0294118^10 - 1) / 0.00241848 = 13903.42. A cut is the same, taken away.
    expect(contributionPotChange(100)).toBeCloseTo(13_903.42, 1);
    expect(contributionPotChange(-100)).toBeCloseTo(-13_903.42, 1);
    expect(contributionPotChange(0)).toBe(0);
  });

  it("by salary sacrifice, both tax and NI rows; with no method saved, salary sacrifice assumed", () => {
    // 32,000, 1,000 more: 20% tax (200) and 8% NI (80).
    const ss = selectContributionChange(
      { ...FACTS, annualSalary: 32_000, isSalarySacrifice: true },
      1000,
      { now: TODAY },
    );
    expect(ss.result?.components.incomeTax).toBe(-200);
    expect(ss.result?.components.nationalInsurance).toBe(-80);
    expect(ss.figures?.rowKeys).toEqual(["incomeTax", "nationalInsurance"]);
    expect(ss.figures?.method).toBe("salary-sacrifice");
    const assumed = selectContributionChange(
      { ...FACTS, annualSalary: 32_000, isSalarySacrifice: null },
      1000,
      { now: TODAY },
    );
    expect(assumed.missing).toEqual(["isSalarySacrifice"]);
    expect(assumed.methodAssumed).toBe(true);
    expect(assumed.result).toBeNull();
  });

  it("no change, a change under 50p, and missing facts give no result", () => {
    expect(selectContributionChange(FACTS, 0, { now: TODAY }).result).toBeNull();
    expect(selectContributionChange(FACTS, 0.4, { now: TODAY }).figures).toBeNull();
    // 0.5 rounds to 1 pound: a result.
    expect(selectContributionChange(FACTS, 0.5, { now: TODAY }).result?.deltaGross).toBe(0);
    const missing = selectContributionChange({ ...FACTS, employmentType: "self-employed" }, 1160, {
      now: TODAY,
    });
    expect(missing.missing).toEqual(["employmentType"]);
    expect(missing.result).toBeNull();
  });

  it("a Scottish taxpayer in 2027/28: the refusal line, and none while facts are missing", () => {
    const refused = selectContributionChange({ ...FACTS, taxRegion: "SCOTLAND" }, 1160, {
      now: new Date("2027-06-01T12:00:00Z"),
    });
    expect(refused.result).toBeNull();
    expect(refused.figures).toBeNull();
    expect(refused.isUnverified).toBe(false);
    expect(refused.refusalNotice).toBe(
      "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
    );
    expect(
      selectContributionChange({ ...FACTS, taxRegion: "SCOTLAND", annualSalary: null }, 1160, {
        now: new Date("2027-06-01T12:00:00Z"),
      }).refusalNotice,
    ).toBeNull();
  });

  it("a provisional year is an unverified estimate", () => {
    expect(
      selectContributionChange(FACTS, 1160, { now: new Date("2027-06-01T12:00:00Z") }).isUnverified,
    ).toBe(true);
  });
});

describe("the page", () => {
  const TAPER = {
    accounts: [
      {
        id: "now",
        type: "Pension" as const,
        balance: 150_000.4,
        monthlyContribution: 200,
        isCurrent: true,
      },
      {
        id: "old",
        type: "Pension" as const,
        balance: 40_000,
        monthlyContribution: 75,
        isCurrent: false,
      },
    ],
    profile: {
      employmentType: "employed" as const,
      annualSalary: 112_000,
      taxRegion: "ENGLAND" as const,
      pensionPercent: 4,
      pensionEmployerPercent: 6,
      isSalarySacrifice: true,
      isSalarySacrificeEmployerNi: true,
    },
  };

  it("from the API rows: pots, going in each month, the paid-in line and the £100,000 line", () => {
    // Pots 190,000.40. Going in 112,000 x 10% / 12 = 933.33, employer NI 15% x 4,480 / 12 = 56,
    // the current pot's 200: 1,189.33; a year 14,272.
    const page = selectPensionPageFromRows({ ...TAPER, details: [], today: TODAY });
    expect(page.potsTotal).toBeCloseTo(190_000.4, 2);
    expect(page.potsWorking).not.toBeNull();
    expect(page.potPayments).toBe(200);
    expect(page.monthlyTotal).toBeCloseTo(1189.33, 2);
    expect(page.monthlyWorking).not.toBeNull();
    expect(page.annualPaidIn).toBeCloseTo(14_272, 2);
    expect(page.includesPotPayments).toBe(true);
    expect(page.paysFromSalary).toBe(true);
    expect(page.ratesNotSet).toBe(false);
    expect(page.isEmpty).toBe(false);
    expect(page.rulesLines[0]).toBe("At your saved figures, £14,272 a year is paid in.");
    // 112,000 less 4% (4,480) is 107,520, less the pots' 200 a month (2,400) is 105,120.
    expect(page.taxTrap.analysis.contributionRequiredToEscapeGbp).toBe(5120);
    expect(page.ownContribution).toBeNull();
    expect(page.ratesContext.ratesYear).toBe("2026/27");
  });

  it("a salary with no rates: unknown going in and the rates prompt; nothing saved: empty", () => {
    const unanswered = selectPensionPage({
      accounts: [],
      details: [],
      profile: { annualSalary: 40_000 },
      today: TODAY,
    });
    expect(unanswered.monthlyTotal).toBeNull();
    expect(unanswered.annualPaidIn).toBeNull();
    expect(unanswered.ratesNotSet).toBe(true);
    expect(unanswered.isEmpty).toBe(false);
    expect(selectPensionPageFromRows({ today: TODAY }).isEmpty).toBe(true);
    // A pot and no salary: not empty, and rates are not asked for without a salary.
    const potOnly = selectPensionPage({
      accounts: [{ id: "p", type: "Pension", balance: 5000, monthlyContribution: 50 }],
      details: [],
      profile: {},
      today: TODAY,
    });
    expect(potOnly.isEmpty).toBe(false);
    expect(potOnly.ratesNotSet).toBe(false);
    expect(potOnly.includesPotPayments).toBe(false);
    // Rates with no salary pay nothing in.
    expect(potOnly.paysFromSalary).toBe(false);
    expect(potOnly.monthlyTotal).toBe(50);
  });
});

describe("edges the mutation run found untested", () => {
  it("a saved rate must be a finite figure of 0 or more", () => {
    expect(savedPensionRate(0)).toBe(0);
    expect(savedPensionRate(-1)).toBeNull();
    expect(savedPensionRate(Number.POSITIVE_INFINITY)).toBeNull();
    expect(savedPensionRate(null)).toBeNull();
  });

  it("the hints and the rate text leave out a rate or pounds that are not finite", () => {
    expect(contributionPercentHint(Number.POSITIVE_INFINITY)).toBeUndefined();
    expect(contributionMonthlyHint(Number.POSITIVE_INFINITY, pounds)).toBeUndefined();
    // 0% reads as the percentage alone, even with pounds known.
    expect(contributionRateText(0, 100, pounds)).toBe("0% of salary");
    expect(contributionRateText(5, Number.POSITIVE_INFINITY, pounds)).toBe("5% of salary");
    expect(contributionRateText(5, null, pounds)).toBe("5% of salary");
  });

  it("the illustration's rates are shown to one place", () => {
    // 6.125 to one place is 6.1; 5.55 is 5.6 (en-GB rounds half away from zero).
    expect(pensionZoneSummary(50_000, 5.55, 6.125, true)).toBe(
      "Your illustration: a contribution of 6.1% instead of 5.6%.",
    );
  });

  it("without a salary the starting line has no pounds a month", () => {
    expect(pensionZoneSummary(0, 5, 5, false)).toBe(
      "Starting from your contribution of 5% of your £0 salary.",
    );
  });

  it("a null rate or payment on a current pot reads as none", () => {
    const pots = pensionPagePots(
      [
        {
          id: "a",
          type: "Pension",
          balance: 10_000,
          interestRate: null,
          monthlyContribution: null,
        },
      ],
      [],
    );
    expect(pots.map((p) => [p.balance, p.interestRate, p.monthlyContribution])).toEqual([
      [10_000, null, 0],
    ]);
  });

  it("an empty answer on the profile keeps the earlier answer", () => {
    const facts = savedContributionFacts({ annualSalary: 50_000 });
    const scottish = pensionProfileFacts(
      { taxRegion: null, annualSalary: 50_000 },
      { taxRegion: "SCOTLAND" },
      facts,
    );
    expect(scottish.savedFacts.taxRegion).toBe("SCOTLAND");
    const kept = pensionProfileFacts({ taxRegion: undefined }, { taxRegion: "SCOTLAND" }, facts);
    expect(kept.savedFacts.taxRegion).toBe("SCOTLAND");
  });

  it("a refused year has no notes", () => {
    const refused = selectContributionChange({ ...FACTS, taxRegion: "SCOTLAND" }, 1160, {
      now: new Date("2027-06-01T12:00:00Z"),
    });
    expect(refused.refusalNotice).not.toBeNull();
    expect(refused.notes).toEqual([]);
    expect(refused.figures).toBeNull();
  });

  it("the page's pots total and whether pot payments are added to the salary rates", () => {
    const page = selectPensionPage({
      accounts: [{ id: "p", type: "Pension", balance: 5000 }],
      details: [],
      profile: { annualSalary: 50_000, pensionPercent: 5, pensionEmployerPercent: 3 },
      today: TODAY,
    });
    expect(page.potsTotal).toBe(5000);
    // A salary but no pot payments: nothing is added.
    expect(page.includesPotPayments).toBe(false);
  });
});

const trapAt = (taxRegion: ProfileFacts["taxRegion"], today: Date) =>
  selectPensionTaxTrap({
    taxRegion,
    annualSalary: 110_000,
    employeePercent: 0,
    isSalarySacrifice: false,
    today,
  });

describe("the tax trap under Scottish bands", () => {
  it("uses the Scottish bands in a year that has them, and the other UK bands in one that does not", () => {
    const dec2026 = new Date("2026-12-04T12:00:00Z");
    const jun2027 = new Date("2027-06-01T12:00:00Z");
    expect(trapAt("SCOTLAND", dec2026).analysis).not.toEqual(trapAt("ENGLAND", dec2026).analysis);
    expect(trapAt("SCOTLAND", jun2027).analysis).toEqual(trapAt("ENGLAND", jun2027).analysis);
    expect(trapAt("SCOTLAND", jun2027).knownRegion).toBe("SCOTLAND");
  });
});

const ABOVE_INCOME = "Payments above your income, with the top-up, are left out of this estimate.";

/** The page for a self-employed person with one SIPP. */
const pageFor = (
  annualSalary: number | null,
  monthlyContribution: number,
  profile: Partial<Parameters<typeof selectPensionPage>[0]["profile"]> = {},
) =>
  selectPensionPage({
    accounts: [{ id: "sipp", type: "Pension", balance: 30_000, monthlyContribution }],
    details: [],
    profile: { annualSalary, employmentType: "self-employed", taxRegion: "ENGLAND", ...profile },
    today: TODAY,
  });

/**
 * Self-employed people (decision 2026-12-24-pension-page-self-employed): only the payments on the
 * pots count, a pot holds them with the provider's top-up, and what the person pays is that less
 * basic rate (20%).
 */
describe("a self-employed person's page", () => {
  it("counts the payments on the pots and asks for no rates", () => {
    const page = pageFor(60_000, 250);
    expect(page.monthlyTotal).toBe(250);
    expect(page.annualPaidIn).toBe(3000);
    expect(page.ratesNotSet).toBe(false);
    expect(page.paysFromSalary).toBe(false);
    // 250 with the top-up is 200 paid. The most is 60,000 / 12 = 5,000 with it, 4,000 paid.
    expect(page.ownContribution).toEqual({ savedMonthly: 200, maxMonthly: 4000 });
  });

  it("leaves out rates saved in the profile", () => {
    const page = pageFor(60_000, 250, { pensionPercent: 5, pensionEmployerPercent: 3 });
    expect(page.monthlyTotal).toBe(250);
    expect(page.paysFromSalary).toBe(false);
  });

  it("no payment on a pot: going in is not known, never £0 of rates to add", () => {
    const page = pageFor(60_000, 0);
    expect(page.monthlyTotal).toBeNull();
    expect(page.ratesNotSet).toBe(false);
    expect(page.ownContribution?.savedMonthly).toBe(0);
  });

  it("a saved amount above the annual allowance stays within reach of the input", () => {
    expect(pageFor(200_000, 6250).ownContribution).toEqual({
      savedMonthly: 5000,
      maxMonthly: 5000,
    });
  });

  it("the rules name the limit on tax relief and no employer", () => {
    const lines = pageFor(60_000, 250).rulesLines;
    expect(lines).toContain(
      "Tax relief is given on pension payments up to your earnings for the year, or up to £3,600 if that is more. Both limits count the provider's top-up.",
    );
    expect(lines.join(" ")).not.toMatch(/employer/i);
  });

  it("£60,000, from £200 to £400 a month: £150 less take-home, £250 more into the pension", () => {
    // Extra paid 200 x 12 = 2,400, or 3,000 with the top-up. The basic rate band grows by 3,000, so
    // higher rate tax falls by 20% of it, 600: take-home -2,400 + 600 = -1,800 a year, -150 a month.
    // Relief: 250 into the pension less 150 given up is 100.
    const page = pageFor(60_000, 250);
    const change = selectOwnContributionChange(page.takeHomeFacts, 200, 400, { now: TODAY });
    expect(change.missing).toEqual([]);
    expect(change.result?.before.takeHome).toBeCloseTo(44_311.4, 2);
    expect(change.result?.after.takeHome).toBeCloseTo(42_511.4, 2);
    expect(change.figures).toMatchObject({
      method: "relief-at-source",
      takeHomeMonthly: -150,
      pensionMonthly: 250,
      reliefMonthly: 100,
    });
    expect(change.notes).toEqual([]);
    expect(change.cappedNote).toBeUndefined();
  });

  it("needs only the income, and says when payments above it are left out", () => {
    const none = selectOwnContributionChange(pageFor(null, 250).takeHomeFacts, 200, 400, {
      now: TODAY,
    });
    expect(none.missing).toEqual(["annualSalary"]);
    expect(none.result).toBeNull();
    // 2,000 a month is 30,000 a year with the top-up, above an income of 20,000: 16,000 paid counts.
    const capped = selectOwnContributionChange(pageFor(20_000, 0).takeHomeFacts, 0, 2000, {
      now: TODAY,
    });
    expect(capped.cappedNote).toBe(ABOVE_INCOME);
    expect(capped.figures?.pensionMonthly).toBeCloseTo(20_000 / 12, 2);
  });

  it("a cut from above the income counts only the part below it", () => {
    // 10,000 of income is 8,000 paid. 1,000 a month is 12,000 a year, so 8,000 counts; 500 a month
    // is 6,000. The change is 2,000 paid (166.67 a month) and 2,500 with the top-up (208.33).
    const { takeHomeFacts } = pageFor(10_000, 1250);
    const cut = selectOwnContributionChange(takeHomeFacts, 1000, 500, { now: TODAY });
    expect(cut.figures?.takeHomeMonthly).toBeCloseTo(166.67, 2);
    expect(cut.figures?.pensionMonthly).toBeCloseTo(-208.33, 2);
    expect(cut.cappedNote).toBe(ABOVE_INCOME);
    // 800 a month is 9,600 a year, still above it: nothing that counts has changed, and it says why.
    const above = selectOwnContributionChange(takeHomeFacts, 1000, 800, { now: TODAY });
    expect(above.result).toBeNull();
    expect(above.cappedNote).toBe(ABOVE_INCOME);
  });

  it("a rate saved in the profile does not count towards the £100,000 line", () => {
    // Still 110,000 - 6,000 = 104,000, with 5% saved.
    const page = pageFor(110_000, 500, { pensionPercent: 5 });
    expect(page.taxTrap.analysis.contributionRequiredToEscapeGbp).toBe(4000);
  });

  it("£110,000 with £500 a month in the pots: £4,000 more brings it back to £100,000", () => {
    // 110,000 - 6,000 = 104,000. 4,000 with the top-up is 3,200 paid, 266.67 a month, rounded up.
    const page = pageFor(110_000, 500);
    const required = page.taxTrap.analysis.contributionRequiredToEscapeGbp;
    expect(required).toBe(4000);
    expect(ownMonthlyPaymentFor(required, TODAY)).toBe(267);
    expect(ownTaxTrapContributionSentence(required, pounds)).toBe(
      "In this estimate, an extra £4,000 a year into your pension brings it back to that line. That counts the provider's top-up.",
    );
  });

  it("puts the starting point, the illustration and the helper into words", () => {
    expect(ownPensionZoneSummary(200, 200)).toBe(
      "Starting from the £200 a month you pay in now before the top-up is added.",
    );
    // No payment on a pot is not known to be £0, so it is never said to be.
    expect(ownPensionZoneSummary(0, 0)).toBe("Starting from no monthly payment set on your pots.");
    expect(ownPensionZoneSummary(0, 400)).toBe("Your illustration: you pay in £400 a month.");
    expect(ownPensionZoneSummary(200, 400)).toBe(
      "Your illustration: you pay in £400 a month instead of £200.",
    );
    expect(ownContributionHelper(400, false, TODAY)).toBe(
      "Before the provider's top-up. That makes £500 a month with it.",
    );
    expect(ownContributionHelper(400, true, TODAY)).toBe(
      "Before the provider's top-up. That makes £500 a month with it. Edited. Not saved.",
    );
  });
});
