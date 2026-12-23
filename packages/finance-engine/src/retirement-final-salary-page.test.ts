import { describe, expect, it } from "vite-plus/test";
import { buildRetirementPlanInput } from "./retirement-input.js";
import type { RetirementSavedPlanInput } from "./retirement-input.js";
import {
  retirementArgsFromSaved,
  retirementPlanFormSeed,
  retirementPlanSaveBody,
  selectRetirementPage,
  selectRetirementScenario,
  withFinalSalaryAdded,
  withFinalSalaryChanged,
} from "./retirement-page.js";
import type {
  RetirementFinalSalaryForm,
  RetirementPeriod,
  RetirementScenarioValues,
} from "./retirement-page.js";

/** The page's words for final salary pensions, on the signed cases of the engine's own tests. */
const NOW = new Date("2026-11-17T12:00:00Z");
const pounds = (n: number) => `£${n.toLocaleString("en-GB")}`;
const RISES = { fromAge: 65, yearlyAmount: 10_000, risesWithPrices: true, paidFromSalary: false };
const LEVEL = { ...RISES, risesWithPrices: false };
type Pensions = NonNullable<RetirementSavedPlanInput["finalSalaryPensions"]>;

const argsOf = (
  finalSalaryPensions: Pensions,
  {
    counted = true,
    plan = {},
    accounts = [],
    taxRegion = null,
  }: {
    counted?: boolean;
    plan?: Partial<RetirementSavedPlanInput>;
    accounts?: Parameters<typeof retirementArgsFromSaved>[0]["accounts"];
    taxRegion?: string | null;
  } = {},
) => ({
  ...retirementArgsFromSaved(
    {
      userProfile: {
        birthYear: 1971,
        housingStatus: "own_outright",
        employmentType: "employed",
        annualSalary: 48_000,
        pensionPercent: 5,
        pensionEmployerPercent: 3,
        taxRegion,
      },
      accounts,
      budgetEntries: [],
      retirementPlan: {
        retirementAge: 65,
        planToAge: 85,
        statePensionAge: 67,
        statePensionAnnualForecastGbp: 12_000,
        growthRates: { lower: 0.02, middle: 0.02, higher: 0.02 },
        inflationRate: 0.02,
        finalSalaryPensions,
        ...plan,
      },
    },
    NOW,
  ),
  countFinalSalary: counted,
});

const pageOf = (planArgs: ReturnType<typeof argsOf>, period: RetirementPeriod = "year") =>
  selectRetirementPage({ planArgs, accountDetails: [], formatPounds: pounds, period });

const scenarioOf = (
  planArgs: ReturnType<typeof argsOf>,
  change: Partial<RetirementScenarioValues> = {},
) => {
  const page = pageOf(planArgs);
  return selectRetirementScenario({
    page,
    planArgs,
    values: { ...page.scenarioSeed, ...change },
    isModified: true,
    contributionEdited: false,
    offersLowerPay: true,
    now: NOW,
    formatPounds: pounds,
  });
};

const PAID_FROM_SALARY = { ...RISES, paidFromSalary: true };
const PENSION_ACCOUNT = [{ id: "p", name: "Old pot", type: "Pension", balance: 100_000 }];

const card = (args: ReturnType<typeof argsOf>) => pageOf(args).strip?.[1];
const notes = (pensions: Pensions) =>
  scenarioOf(argsOf(pensions)).drawer?.finalSalaryNotes.join(" ");

describe("the page with final salary pensions", () => {
  it("counts, shows and says nothing of them while the area is off", () => {
    const off = pageOf(argsOf([PAID_FROM_SALARY], { counted: false }));
    const none = pageOf(argsOf([], { counted: false }));
    expect({ ...off, saved: null }).toEqual({ ...none, saved: null });
    expect(off.saved.plan).toEqual(none.saved.plan);
    expect(off.finalSalaryLines).toEqual([]);
    expect(off.workplace).not.toBeNull();
  });

  it("names the age one is counted from, and the estimate when that is after retiring", () => {
    const page = pageOf(
      argsOf([PAID_FROM_SALARY, { ...RISES, fromAge: 60 }, { ...RISES, fromAge: 68 }]),
    );
    expect(page.finalSalaryLines).toEqual([
      "A pension of £10,000 a year before tax is counted from age 65, when this estimate starts.",
      "A pension of £10,000 a year before tax is counted from age 65.",
      // 42,000 less 20% of 29,430.
      "A pension of £10,000 a year before tax is counted from age 68. Whole estimate from age 68: ~£36,100 a year after income tax.",
    ]);
    expect(page.hero.explain).toContain("your final salary or career average pensions, ");
  });

  it("says what one that stays the same amount is worth by then, and names one age", () => {
    const page = pageOf(argsOf([{ ...LEVEL, fromAge: 60, paidFromSalary: true }]));
    expect(page.finalSalaryLines).toEqual([
      "A pension of £10,000 a year before tax is counted from age 65, when this estimate starts. By then it is worth £9,057 a year in today's money. Once paid, it stays the same amount each year, so it buys less as prices rise.",
    ]);
    expect(page.hero.label).toBe("Estimated yearly income at age 65");
    const monthly = pageOf(argsOf([{ ...LEVEL, fromAge: 60 }]), "month");
    expect(monthly.finalSalaryLines[0]).toContain("A pension of £833 a month before tax");
    expect(monthly.finalSalaryLines[0]).toContain("worth £755 a month");
  });

  it("says so when the plan ends first", () => {
    const args = argsOf([{ ...PAID_FROM_SALARY, fromAge: 75 }], { plan: { planToAge: 70 } });
    expect(pageOf(args).finalSalaryLines).toEqual([
      "A pension paid from age 75 is not counted, because this plan ends at age 70. Payments into it from your salary are not counted either.",
    ]);
    expect(pageOf(args).hero.explain).not.toContain("final salary");
  });

  it("puts them on the pensions card, with and without income tax", () => {
    const signedE = argsOf([PAID_FROM_SALARY], { accounts: PENSION_ACCOUNT });
    expect(card(signedE)?.value).toBe("~£12,400");
    expect(card(signedE)?.subtext).toContain("A year from age 67 after income tax");
    // Scottish rates not published: before tax, in the year every pension has started.
    const refused = argsOf([PAID_FROM_SALARY, { ...RISES, fromAge: 70 }], {
      accounts: PENSION_ACCOUNT,
      taxRegion: "SCOTLAND",
    });
    const later = { ...refused, now: new Date("2027-06-01T12:00:00Z"), birthYear: 1972 };
    expect(card(later)?.value).toBe("~£25,000");
    expect(card(later)?.subtext).toContain("from age 70 before tax");
  });

  it("reads no year after the plan, and keeps the State Pension card at its own age", () => {
    // Plan to 65, so the last year is age 64: £10,000, under the £12,570 allowance.
    const short = argsOf([{ ...PAID_FROM_SALARY, fromAge: 60 }], {
      plan: { retirementAge: 60, planToAge: 65 },
    });
    expect(card(short)?.value).toBe("~£10,000");
    expect(card(short)?.subtext).toContain("age 64 after income tax");
    expect(pageOf(short).strip?.[0]).toMatchObject({
      value: "£12,000",
      subtext: "A year from age 67, after income tax",
    });
    expect(pageOf(argsOf([{ ...RISES, fromAge: 72 }])).strip?.[0]?.subtext).toBe(
      "A year from age 67, after income tax",
    );
  });

  it("gives the whole estimate once for an age two pensions start at, before tax when refused", () => {
    const pair = [
      { ...PAID_FROM_SALARY, fromAge: 68 },
      { ...RISES, fromAge: 68 },
    ];
    const lines = pageOf(argsOf(pair)).finalSalaryLines;
    expect(lines[0]).not.toContain("Whole estimate");
    // 32,000 less 20% of 19,430.
    expect(lines[1]).toContain("Whole estimate from age 68: ~£28,100 a year after income tax.");
    const refused = argsOf(pair, { taxRegion: "SCOTLAND" });
    expect(
      pageOf({ ...refused, now: new Date("2027-06-01T12:00:00Z"), birthYear: 1972 })
        .finalSalaryLines[1],
    ).toContain("~£32,000 a year before tax.");
  });

  it("says which money follows spending changes", () => {
    const args = argsOf([RISES], {
      accounts: PENSION_ACCOUNT,
      plan: {
        target: { kind: "typed", yearlyAmount: 20_000 },
        spendingSteps: [{ fromAge: 75, yearlyAmount: 10_000 }],
      },
    });
    expect(pageOf({ ...args, countSpendingSteps: true }).spendingLines.at(-1)).toContain(
      "The State Pension and your final salary or career average pensions do not change with your spending.",
    );
  });

  it("speaks of pension accounts where the usual minimum age is about pots", () => {
    const args = argsOf([{ ...PAID_FROM_SALARY, fromAge: 55 }], {
      accounts: PENSION_ACCOUNT,
      plan: { retirementAge: 55 },
    });
    const younger = { ...args, birthYear: 1972, plan: { ...args.plan, retirementAge: 54 } };
    expect(pageOf(younger).pensionAccessLine).toMatch(
      /^Pension accounts are counted from age 57, the usual minimum age for taking them\. Estimate from age 57: /,
    );
    expect(scenarioOf(younger).note).toContain("Pension accounts are counted from age 57.");
    expect(pageOf(younger).finalSalaryAccountNote).toBe(
      "If you also added a final salary or career average pension as an account, untick that account so it is not counted twice.",
    );
  });

  it("builds no pot from salary payments that go into one, and offers no change to them", () => {
    const args = argsOf([PAID_FROM_SALARY], { accounts: PENSION_ACCOUNT });
    const built = buildRetirementPlanInput(args);
    expect(built.ok && built.input.workplacePension).toBeNull();
    expect(pageOf(args).saved.plan?.pensionPaidInYearlyGbp).toBe(0);
    const scenario = scenarioOf(args, { lowerPayFromAge: 60, lowerPayYearly: 20_000 });
    expect(scenario.lowerPay.offered).toBe(false);
    expect(scenario.lowerPay.needsWorkplace).toBe(false);
    expect(scenario.drawer?.workplaceLine).toBeNull();
    expect(scenario.drawer?.finalSalaryNotes).toHaveLength(4);
    // One paid from elsewhere leaves the workplace pot as it is.
    const kept = scenarioOf(argsOf([RISES], { accounts: PENSION_ACCOUNT }));
    expect(kept.drawer?.workplaceLine).toContain("Workplace pension: 5% from you");
    expect(kept.drawer?.finalSalaryNotes).toHaveLength(2);
  });

  it("follows the what-if's retirement age", () => {
    expect(scenarioOf(argsOf([PAID_FROM_SALARY]), { retirementAge: 68 }).finalSalaryLines).toEqual([
      "A pension of £10,000 a year before tax is counted from age 68, when this estimate starts.",
    ]);
  });

  it("says a rise may be limited only when one rises", () => {
    expect(notes([RISES])).toContain("Some schemes limit how much it goes up.");
    expect(notes([LEVEL])).not.toContain("Some schemes limit");
  });
});

const seed = (pensions: Pensions) => retirementPlanFormSeed(argsOf(pensions).plan);
const save = (rows: Array<RetirementFinalSalaryForm>, on = true) =>
  retirementPlanSaveBody({ ...seed([]), finalSalaryPensions: rows }, [], false, on);

describe("the form's final salary pensions", () => {
  it("sends back what is saved, and never names them while the area is off", () => {
    const rows = seed([PAID_FROM_SALARY, LEVEL]).finalSalaryPensions;
    const on = save(rows);
    expect(on.ok && on.body.finalSalaryPensions).toEqual([PAID_FROM_SALARY, LEVEL]);
    const off = save(rows, false);
    expect(off.ok && off.body.finalSalaryPensions).toBeUndefined();
  });

  it("adds up to three, with nothing chosen, and leaves an untouched row out", () => {
    const three = withFinalSalaryAdded(withFinalSalaryAdded(withFinalSalaryAdded([])));
    expect(withFinalSalaryAdded(three)).toHaveLength(3);
    expect(three[0]?.risesWithPrices).toBeNull();
    const saved = save(three);
    expect(saved.ok && saved.body.finalSalaryPensions).toEqual([]);
  });

  it("lets salary pay into one at a time", () => {
    const rows = withFinalSalaryAdded(seed([PAID_FROM_SALARY]).finalSalaryPensions);
    const second = rows[1]?.key ?? -1;
    expect(
      withFinalSalaryChanged(rows, second, { paidFromSalary: true }).map((r) => r.paidFromSalary),
    ).toEqual([false, true]);
    expect(withFinalSalaryChanged(rows, second, { fromAge: "60" })[0]?.paidFromSalary).toBe(true);
  });

  it.each([
    [{ yearlyAmount: "" }, "Pension 1: enter a yearly amount above £0."],
    [{ yearlyAmount: "0" }, "Pension 1: enter a yearly amount above £0."],
    [{ yearlyAmount: "lots" }, "Pension 1: enter a yearly amount above £0."],
    [{ fromAge: "" }, "Pension 1: enter the age it is paid from, from 50 to 75."],
    [{ fromAge: "49" }, "from 50 to 75."],
    [{ fromAge: "76" }, "from 50 to 75."],
    [{ fromAge: "65.5" }, "from 50 to 75."],
    [
      { risesWithPrices: null },
      "Pension 1: choose whether it goes up with prices once it is paid.",
    ],
  ])("refuses %j", (change, error) => {
    const rows = seed([RISES]).finalSalaryPensions.map((row) => ({ ...row, ...change }));
    const result = save(rows);
    expect(result.ok ? null : result.error).toContain(error);
  });
});
