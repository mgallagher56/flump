import { describe, expect, it } from "vite-plus/test";
import { selectPayPage } from "./pay-page.js";
import type { StoredProfile } from "./picture/input.js";
import { emptyPlanDraft, planDraftOnSaved } from "./plan-drafts.js";
import {
  asksLaterJobPay,
  profitMonths,
  selfEmployedChanges,
  selfEmployedEstimate,
  selfEmployedNotes,
  selfEmployedRefusal,
  withWorkMonth,
} from "./plan-self-employed.js";
import type { SelfEmployedDraft } from "./plan-self-employed.js";
import { PLAN_STARTERS, planStartersFor } from "./plan-starter-names.js";
import { lastPlanMonth, planDraftProblems } from "./plan-starters.js";
import { SELF_EMPLOYED_WORDS } from "./testing/selfEmployedWords.js";
import type { UkTaxYear } from "./types.js";

const pay = (profile: StoredProfile | null, taxYear: UkTaxYear = "2026/27") =>
  selectPayPage({ profile, annualSalary: null, taxYear });
const ENGLAND = pay({ taxRegion: "ENGLAND" });
const SCOTLAND = pay({ taxRegion: "SCOTLAND" });

const opened = (over: Partial<SelfEmployedDraft> = {}, page = ENGLAND): SelfEmployedDraft => {
  const draft = emptyPlanDraft("selfEmployed", page);
  if (draft.starter !== "selfEmployed") {
    throw new Error("The wrong form opened.");
  }
  return { ...draft, ...over };
};
const same = (month: string, profit: number, over: Partial<SelfEmployedDraft> = {}) => ({
  month,
  by: "same" as const,
  profit,
  jobFirst: 0,
  jobLater: 0,
  ...over,
});

const work = (thisMonth: string, over: Partial<SelfEmployedDraft>, page = ENGLAND) => {
  const draft = opened(over, page);
  const last = lastPlanMonth(thisMonth);
  let next = 0;
  const changes = selfEmployedChanges(
    draft,
    thisMonth,
    last,
    () => `id${++next}`,
    SELF_EMPLOYED_WORDS,
  );
  const estimate = selfEmployedEstimate(draft, thisMonth, last);
  if (estimate === null) {
    throw new Error("Nothing was worked out.");
  }
  return {
    ...estimate,
    whole: changes ?? [],
    paid: estimate.payments.map(({ month, amount }) => [month, amount]),
    bills: estimate.years.map(({ tax, setAside }) => [tax, setAside]),
    changes: (changes ?? []).map((change) =>
      change.kind === "add"
        ? [change.name, change.amount, change.startMonth, change.endMonth]
        : [change.lineName, change.kind],
    ),
  };
};

describe("tax on new work, to the penny (signed by fable-decider, 25 December 2026)", () => {
  it("£30,000 in a full year", () => {
    const result = work("2027-03", same("2027-04", 2500));
    // 17,430 x 20% = 3,486. 17,430 x 6% = 1,045.80. Together 4,531.80, or 377.65 a month.
    expect(result.years[0]).toEqual({
      taxYear: "2027/28",
      months: 12,
      profit: 30_000,
      jobPay: 0,
      incomeTax: 3486,
      nationalInsurance: 1045.8,
      takenFromPay: 0,
      tax: 4531.8,
      setAside: 377.65,
    });
    // January 2029: 4,531.80 and half of it again, 2,265.90 = 6,797.70.
    expect(result.paid).toEqual([["2029-01", 6797.7]]);
    expect(result.firstAfter).toEqual({ month: "2029-07", amount: 2265.9 });
  });

  it("keeps a payment due after the plan out of it, and names the first one", () => {
    const result = work("2026-12", same("2027-04", 2500));
    expect(result.paid).toEqual([]);
    expect(result.firstAfter).toEqual({ month: "2029-01", amount: 6797.7 });
    expect(result.changes).toEqual([["New work", 2500, "2027-04", null]]);
  });

  it("counts pay from a job left part way through the year", () => {
    const result = work("2026-12", same("2027-01", 3000, { jobFirst: 27_000 }));
    // 2026/27: tax on 36,000 is 4,686 and on 27,000 is 2,886, so 1,800. 9,000 has no Class 4.
    // 2027/28: 4,686 + 23,430 x 6% (1,405.80) = 6,091.80, or 507.65 a month.
    // 2028/29 is the same as the year before.
    expect(result.bills).toEqual([
      [1800, 600],
      [6091.8, 507.65],
      [6091.8, 507.65],
    ]);
    expect(result.paid).toEqual([
      ["2028-01", 2700],
      ["2028-07", 900],
    ]);
    // 6,091.80 - 1,800 + 3,045.90 = 7,337.70.
    expect(result.firstAfter).toEqual({ month: "2029-01", amount: 7337.7 });
  });

  it("takes off the tax typed from a P45 instead", () => {
    const left = { jobFirst: 27_000, taxTaken: 3514.5 };
    const result = work("2026-12", same("2027-01", 3000, left));
    // 4,686 - 3,514.50 = 1,171.50, and half of it is 585.75.
    expect(result.bills[0]).toEqual([1171.5, 390.5]);
    expect(result.paid).toEqual([
      ["2028-01", 1757.25],
      ["2028-07", 585.75],
    ]);
    expect(result.firstAfter).toEqual({ month: "2029-01", amount: 7966.2 });
    const more = work("2026-12", same("2027-01", 3000, { ...left, taxTaken: 5000 }));
    expect([more.bills[0], more.paid, more.overpaid]).toEqual([[0, 0], [], null]);
  });

  it("holds Class 4 to its annual maximum beside a job that carries on", () => {
    const job = { jobFirst: 45_000, jobLater: 45_000 };
    const result = work("2026-12", same("2026-12", 5000, job));
    // 2026/27: 13,432 - 6,486 = 6,946. Class 4 is 7,430 x 2% = 148.60, not x 6%.
    // 2027/28: 30,432 - 6,486 = 23,946. Class 4 is 47,430 x 2% = 948.60.
    expect(result.years.slice(0, 2).map((year) => [year.nationalInsurance, year.tax])).toEqual([
      [148.6, 7094.6],
      [948.6, 24_894.6],
    ]);
    expect(result.bills.slice(0, 2).map(([, setAside]) => setAside)).toEqual([1773.65, 2074.55]);
    expect(result.paid).toEqual([
      ["2028-01", 10_641.9],
      ["2028-07", 3547.3],
    ]);
  });

  it("uses Scottish rates for a Scottish taxpayer", () => {
    const full = work("2027-03", same("2027-04", 2500), SCOTLAND);
    // 3,967 x 19% + 12,989 x 20% + 474 x 21% = 3,451.07. With Class 4, 4,496.87.
    expect(full.bills[0]).toEqual([4496.87, 374.74]);
    // Half is 2,248.435, so 2,248.44: 4,496.87 + 2,248.44 = 6,745.31.
    expect(full.paid).toEqual([["2029-01", 6745.31]]);
    const part = work("2026-12", same("2026-12", 4000), SCOTLAND);
    // 3,430 x 19% = 651.70 and 3,430 x 6% = 205.80: 857.50.
    expect(part.bills[0]).toEqual([857.5, 214.38]);
    expect(part.paid).toEqual([["2028-01", 857.5]]);
  });

  it("takes payments on account off the next January", () => {
    const result = work("2027-02", same("2027-02", 5000, { jobFirst: 20_000 }));
    // 2026/27: 3,486 - 1,486 = 2,000. 2027/28: 11,432 + 2,456.60 = 13,888.60.
    expect(result.bills.slice(0, 2)).toEqual([
      [2000, 1000],
      [13_888.6, 1157.38],
    ]);
    // 13,888.60 - 2,000 + 6,944.30 = 18,832.90.
    expect(result.paid).toEqual([
      ["2028-01", 3000],
      ["2028-07", 1000],
      ["2029-01", 18_832.9],
    ]);
  });

  it("asks for payments on account from £1,000", () => {
    const under = work("2026-12", same("2027-01", 1665, { jobFirst: 30_000 }));
    // 4,995 x 20% = 999.
    expect(under.paid).toEqual([["2028-01", 999]]);
    const at = work("2026-12", {
      month: "2027-01",
      by: "months",
      firstMonths: {
        profitMonth1: 1666,
        ...Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`profitMonth${i + 2}`, 1667])),
      },
      profitAfter: 1667,
      jobFirst: 30_000,
      jobLater: 0,
    });
    // 5,000 x 20% = 1,000, and 500 on account.
    expect(at.bills[0]).toEqual([1000, 333.33]);
    expect(at.paid).toEqual([
      ["2028-01", 1500],
      ["2028-07", 500],
    ]);
  });

  it.each([
    // 5,486 taken is more than 80% of 6,686.
    [40_000, 3000, [["2028-01", 1200]]],
    // 3,486 is not more than 80% of 5,086.
    [
      30_000,
      4000,
      [
        ["2028-01", 2400],
        ["2028-07", 800],
      ],
    ],
    // 4,800 is exactly 80% of 6,000.
    [
      36_570,
      3000,
      [
        ["2028-01", 1800],
        ["2028-07", 600],
      ],
    ],
  ])("leaves them out above 80%% taken from pay: %d", (jobFirst, profit, paid) => {
    expect(work("2026-12", same("2027-02", profit, { jobFirst })).paid).toEqual(paid);
  });

  it("adds nothing for a first year with no tax", () => {
    const result = work("2026-12", same("2027-03", 2000));
    expect(result.bills[0]).toEqual([0, 0]);
    expect(result.paid).toEqual([]);
    // 2027/28: 11,430 x 26% = 2,971.80, and with half of it again 4,457.70.
    expect(result.firstAfter).toEqual({ month: "2029-01", amount: 4457.7 });
  });

  it("says when payments on account were more than the next bill, and brings no money in", () => {
    const result = work("2027-02", {
      month: "2027-02",
      by: "months",
      firstMonths: { profitMonth1: 10_000, profitMonth2: 10_000 },
      profitAfter: 500,
      jobFirst: 0,
      jobLater: 0,
    });
    // 7,430 x 26% = 1,931.80, then 965.90 on account twice.
    expect(result.paid).toEqual([
      ["2028-01", 2897.7],
      ["2028-07", 965.9],
    ]);
    expect(result.overpaid).toEqual({ month: "2029-01", amount: 1931.8 });
    expect(result.changes).toEqual([
      ["New work", 10_000, "2027-02", "2027-03"],
      ["New work", 500, "2028-02", null],
      ["Self Assessment tax", 2897.7, "2028-01", "2028-01"],
      ["Self Assessment tax", 965.9, "2028-07", "2028-07"],
    ]);
  });
});

const problems = (over: Partial<SelfEmployedDraft> = {}, page = ENGLAND) =>
  planDraftProblems(opened(over, page), "2026-12");

describe("payments made that come to more than the tax", () => {
  it("says how much more than the tax, not what is left after the next payment", () => {
    const result = work("2027-02", {
      month: "2027-02",
      by: "months",
      firstMonths: { profitMonth1: 10_000, profitMonth2: 10_000, profitMonth3: 1500 },
      profitAfter: 8000,
      jobFirst: 0,
      jobLater: 0,
    });
    // 1,500 + 2 x 8,000 = 17,500. 4,930 x 26% = 1,281.80. 1,931.80 - 1,281.80 = 650.
    expect(result.bills[1]?.[0]).toBe(1281.8);
    expect(result.overpaid).toEqual({ month: "2029-01", amount: 650 });
    expect(result.paid).toHaveLength(2);
  });
});

describe("the form", () => {
  const PAY = { ref: { link: "take_home" as const }, name: "Take-home pay" };
  it("opens with nothing picked or typed, and asks for it", () => {
    const { starter, rates, lines, firstMonths, ...rest } = opened();
    expect([lines, firstMonths]).toEqual([[], {}]);
    expect(new Set(Object.values(rest))).toEqual(new Set([null]));
    expect(problems()).toEqual(["from", "profitBy", "jobFirst"]);
  });

  it("asks about later job pay only when a later tax year starts in the plan", () => {
    expect(problems(same("2027-01", 3000, { jobLater: null }))).toEqual(["jobLater"]);
    expect(problems(same("2028-11", 3000, { jobLater: null }))).toEqual([]);
    expect(asksLaterJobPay(opened(), "2028-11")).toBe(false);
  });

  it("needs some money in, month by month, and an amount for later months", () => {
    const months = { month: "2027-01", by: "months" as const, jobFirst: 0, jobLater: 0 };
    expect(problems({ ...months })).toEqual(["profitMonths", "profitAfter"]);
    expect(problems({ ...months, profitAfter: 0 })).toEqual(["profitMonths"]);
    expect(problems({ ...months, profitAfter: 0, firstMonths: { profitMonth3: 100 } })).toEqual([]);
    expect(problems({ ...months, profitAfter: 0, firstMonths: { profitMonth3: -1 } })).toEqual([
      "profitMonth3",
    ]);
  });

  it("gives a month its own field only inside the plan", () => {
    expect(profitMonths("2027-01", "2028-11")).toHaveLength(12);
    expect(profitMonths("2028-10", "2028-11").map(({ month }) => month)).toEqual([
      "2028-10",
      "2028-11",
    ]);
  });

  it("counts from the month shown to the last one, and no job pay or tax below 0", () => {
    const from = (month: string) => problems(same(month, 3000)).includes("from");
    expect(["2026-11", "2026-12", "2028-11", "2028-12"].map(from)).toEqual([
      true,
      false,
      false,
      true,
    ]);
    const early = opened(same("2026-11", 3000));
    expect(selfEmployedEstimate(early, "2026-12", "2028-11")).toBeNull();
    expect(problems(same("2027-01", 0))).toEqual(["profit"]);
    expect(problems(same("2027-01", 3000, { jobFirst: -1 }))).toEqual(["jobFirst"]);
    expect(problems(same("2027-01", 3000, { taxTaken: -1 }))).toEqual(["taxTaken"]);
    expect(problems(same("2027-01", 3000, { taxTaken: 0 }))).toEqual([]);
  });

  it("asks for job pay again when the work moves to another tax year", () => {
    const typed = opened(same("2027-01", 3000, { jobFirst: 45_000, taxTaken: 6486 }));
    expect(withWorkMonth(typed, "2027-03")).toEqual({ ...typed, month: "2027-03" });
    expect(withWorkMonth(typed, "2027-04")).toEqual({
      ...typed,
      month: "2027-04",
      jobFirst: null,
      taxTaken: null,
    });
    expect(withWorkMonth({ ...typed, month: null }, "2027-04").jobFirst).toBe(45_000);
  });

  it("saves the new work as money in, and its tax as a bill paid once", () => {
    const { whole } = work("2026-12", same("2027-01", 3000, { jobFirst: 27_000 }));
    expect(whole.slice(0, 2)).toEqual([
      {
        id: "id1",
        kind: "add",
        name: "New work",
        category: "income",
        isIncome: true,
        isEssential: true,
        amount: 3000,
        frequency: "monthly",
        startMonth: "2027-01",
        endMonth: null,
      },
      {
        id: "id2",
        kind: "add",
        name: "Self Assessment tax",
        category: "bills",
        isIncome: false,
        isEssential: true,
        amount: 2700,
        frequency: "monthly",
        startMonth: "2028-01",
        endMonth: "2028-01",
      },
    ]);
  });

  it("stops the pay picked for good, with nothing about the job kept", () => {
    const { changes } = work("2026-12", same("2027-01", 3000, { jobFirst: 27_000, lines: [PAY] }));
    expect(changes).toEqual([
      ["Take-home pay", "stop"],
      ["New work", 3000, "2027-01", null],
      ["Self Assessment tax", 2700, "2028-01", "2028-01"],
      ["Self Assessment tax", 900, "2028-07", "2028-07"],
    ]);
  });

  it("gives no figure where the region's rates are not published", () => {
    const later = pay({ taxRegion: "SCOTLAND" }, "2027/28");
    const draft = opened(same("2027-05", 3000), later);
    expect(selfEmployedRefusal(draft)).toMatch(/^Scottish Income Tax rates for 2027\/28/);
    expect(selfEmployedEstimate(draft, "2027-05", "2029-04")).toBeNull();
    expect(planDraftProblems(draft, "2027-05")).toEqual(["taxRates"]);
  });

  it("names the rates used, and a region it had to assume", () => {
    expect(selfEmployedNotes(opened())).toEqual({
      taxYear: "2026/27",
      announced: false,
      region: null,
      onAccountFrom: 1000,
    });
    const assumed = selfEmployedNotes(opened({}, pay(null, "2027/28")));
    expect(assumed?.announced).toBe(true);
    expect(assumed?.region).toMatch(/^Assuming England/);
  });

  it("is offered in the UK only", () => {
    const abroad = pay({ country: "IE" });
    expect(planStartersFor(ENGLAND)).toEqual(PLAN_STARTERS);
    expect(planStartersFor(abroad)).toEqual(PLAN_STARTERS.filter((s) => s !== "selfEmployed"));
    expect(planStartersFor(null)).not.toContain("selfEmployed");
    expect(problems(same("2027-01", 3000), abroad)).toEqual(["taxRates"]);
  });

  it("follows a tax region changed while the form is open", () => {
    const draft = planDraftOnSaved(opened(same("2027-04", 2500)), SCOTLAND, []);
    expect(draft).toMatchObject({ rates: { region: "SCOTLAND" }, profit: 2500 });
  });
});
