import type { PlanAmountChange, PlanChange, PlanCover } from "@flump/finance-engine/plans";
import { PLAN_STARTERS } from "@flump/finance-engine/plans";
import { describe, expect, it } from "vite-plus/test";
import {
  coverWords,
  differenceWords,
  endBalanceWords,
  lowestBalanceWords,
  PLAN_A_CHANGE,
  PLAN_FORM,
  PLAN_FORM_PROBLEM,
  PLAN_RESULT,
  PLAN_STARTER_DETAIL,
  PLAN_STARTER_NAME,
  PLAN_USE,
  planChangeWords,
  shortMonthsWords,
} from "./planAChange.js";

const rent = { line: { link: "housing" }, lineName: "Rent" } as const;
const id = "00000000-0000-4000-8000-000000000001";

const months = { fromMonth: "2027-06", toMonth: null };
const stop: PlanChange = { id, kind: "stop", ...rent, ...months };
const amount = (to: PlanAmountChange["to"], toMonth: string | null = null): PlanChange => ({
  id,
  kind: "amount",
  ...rent,
  ...months,
  to,
  toMonth,
});

const boiler: PlanChange = {
  id,
  kind: "add",
  name: "Boiler",
  category: "housing",
  isIncome: false,
  isEssential: true,
  amount: 2500,
  frequency: "monthly",
  startMonth: "2027-03",
  endMonth: "2027-03",
};

describe("a change in one line", () => {
  it.each<[PlanChange, string]>([
    [boiler, "Boiler: £2,500 in March 2027"],
    [
      { ...boiler, amount: 90, endMonth: "2027-08" },
      "Boiler: £90 a month from March 2027 to August 2027",
    ],
    [
      { ...boiler, amount: 90, frequency: "weekly", endMonth: null },
      "Boiler: £90 a week from March 2027",
    ],
    [amount({ amount: 950, frequency: "monthly" }), "Rent: £950 a month from June 2027"],
    [amount({ percent: 10 }), "Rent: 10% more from June 2027"],
    [amount({ percent: -5 }, "2027-09"), "Rent: 5% less from June 2027 to September 2027"],
    [stop, "Rent: stops from June 2027"],
    [{ ...stop, toMonth: "2027-08" }, "Rent: paused from June 2027 to August 2027"],
  ])("reads %#", (one, words) => {
    expect(planChangeWords(one)).toBe(words);
  });
});

describe("the savings balance", () => {
  const balance = {
    lowest: 1250,
    lowestMonth: "2027-03",
    end: 3400,
    endMonth: "2028-11",
    beyond: 0,
  };

  it("gives the lowest and the end with their months", () => {
    expect(lowestBalanceWords(balance)).toBe("Lowest: £1,250 in March 2027.");
    expect(endBalanceWords(balance)).toBe("At the end: £3,400 in November 2028.");
  });

  it("stops at £0 and says what short months would need", () => {
    expect(lowestBalanceWords({ ...balance, lowest: 0, beyond: 120 })).toBe(
      "Lowest: £0 from March 2027. Short months would need £120 more than your savings in Flump.",
    );
  });
});

describe("what sits beside the person's figures", () => {
  it("states a difference the same way in both directions", () => {
    expect(differenceWords(500, 200)).toBe("£300 less than your figures");
    expect(differenceWords(200, 500)).toBe("£300 more than your figures");
    expect(differenceWords(200, 200.2)).toBe("The same as your figures");
  });

  it("counts short months", () => {
    expect([0, 1, 5].map(shortMonthsWords)).toEqual(["None", "1 month", "5 months"]);
  });

  it("says how far savings go", () => {
    const some: PlanCover = {
      kind: "part",
      lastCovered: "2027-08",
      covered: 5,
      firstUncovered: "2027-09",
      beyond: 120,
    };
    const beyond =
      "From September 2027, short months would need £120 more than your savings in Flump.";
    expect(coverWords(some)).toEqual([
      "Savings in Flump would cover 5 short months up to August 2027.",
      beyond,
    ]);
    expect(coverWords({ ...some, lastCovered: null, covered: 0 })).toEqual([beyond]);
    expect(coverWords({ kind: "all" })).toEqual([
      "Savings in Flump would cover every short month in these 12 months.",
    ]);
    expect(coverWords({ kind: "none" })).toEqual(["No short months in these 12 months."]);
  });
});

describe("the advice policy's words", () => {
  const strings = (value: unknown): Array<string> => {
    if (typeof value === "string") {
      return [value];
    }
    return typeof value === "object" && value !== null ? Object.values(value).flatMap(strings) : [];
  };
  const all = strings([
    PLAN_A_CHANGE,
    PLAN_RESULT,
    PLAN_FORM,
    PLAN_FORM_PROBLEM,
    PLAN_USE,
    PLAN_STARTER_NAME,
    PLAN_STARTER_DETAIL,
  ]);

  it("names every starter", () => {
    expect(PLAN_STARTERS.every((starter) => PLAN_STARTER_DETAIL[starter] !== "")).toBe(true);
  });

  it("does not judge, push, or name credit, benefits or insurance", () => {
    expect(all.length).toBeGreaterThan(80);
    expect(
      all.filter((words) =>
        /\b(run out|overdraft|borrow|loan|credit|finance|interest-free|APR|cheaper|better|costs you|runway|should|apply|redundan|sick|benefits?|insurance|maternity)\b/i.test(
          words,
        ),
      ),
    ).toEqual([]);
  });
});
