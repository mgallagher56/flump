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
  PLAN_LINE_WORDS,
  PLAN_RESULT,
  PLAN_STARTER_DETAIL,
  PLAN_STARTER_NAME,
  PLAN_USE,
  planChangeWords,
  shortMonthsWords,
} from "./planAChange.js";
import { PLAN_HAVE_CHILD, PLAN_MOVE_HOME } from "./planAChangeForms.js";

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

describe("words with a name, an amount or a month in them", () => {
  it.each([
    [PLAN_A_CHANGE.editChange("Rent"), "Edit Rent"],
    [PLAN_A_CHANGE.removeChange("Rent"), "Remove Rent"],
    [PLAN_A_CHANGE.copyName("New car"), "Copy of New car"],
    [PLAN_A_CHANGE.deleteQuestion("New car"), "Delete New car?"],
    [PLAN_A_CHANGE.actionsFor("New car"), "Actions for New car"],
    [PLAN_A_CHANGE.lastEdited("4 May 2027"), "Last edited 4 May 2027"],
    [PLAN_A_CHANGE.atLimit(1), "You have 1 saved plan and Flump Plus can keep more."],
    [PLAN_A_CHANGE.atLimit(3), "You have 3 saved plans and Flump Plus can keep more."],
    [PLAN_RESULT.monthsCaption("Left over", 0), "Left over in the next 12 months"],
    [PLAN_RESULT.monthsCaption("Left over", 1), "Left over in the 12 months after"],
    [PLAN_FORM.totalPaid(4200), "Total paid: £4,200"],
    [PLAN_FORM.optional("Amount"), "Amount (optional)"],
    [PLAN_FORM.percentHint(null), "It goes up once in the month you pick."],
    [PLAN_FORM.percentHint("2027-04"), "It goes up once in April 2027."],
    [PLAN_MOVE_HOME.taxLine("Stamp Duty", 2500), "Estimated Stamp Duty: £2,500"],
    [PLAN_MOVE_HOME.worked(200_000, 1169), "A mortgage of £200,000 would be £1,169 a month."],
    [PLAN_MOVE_HOME.upFront(52_500), "Paid in the month you move: £52,500"],
    [PLAN_USE.useName("Rent"), "Use in my budget: Rent"],
    [PLAN_LINE_WORDS.firstPayment("Car"), "Car first payment"],
    [PLAN_LINE_WORDS.monthlyPayments("Car"), "Car monthly payments"],
  ])("reads %#", (words, expected) => {
    expect(words).toBe(expected);
  });

  it("names the tax on buying a home by where the home is", () => {
    expect(
      ([null, "ENGLAND_NI", "SCOTLAND", "WALES"] as const).map(PLAN_LINE_WORDS.propertyTax),
    ).toEqual([
      "Tax on buying the home",
      "Stamp Duty",
      "Land and Buildings Transaction Tax",
      "Land Transaction Tax",
    ]);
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
          words.replaceAll("Child Benefit", ""),
        ),
      ),
    ).toEqual([]);
  });

  it("names leave and Child Benefit on the child form without judging or pushing", () => {
    const child = strings([
      PLAN_HAVE_CHILD,
      PLAN_HAVE_CHILD.weeksHint(52),
      PLAN_HAVE_CHILD.benefitLine(119.47, "2027-03"),
      PLAN_HAVE_CHILD.announced("2027/28"),
      PLAN_HAVE_CHILD.latestRates("2027/28"),
    ]);
    expect(child).toContain("Estimated Child Benefit: £119.47 a month from March 2027");
    expect(
      child.filter((words) =>
        /\b(baby|run out|overdraft|borrow|loan|credit|cheaper|better|should|apply|claim|entitled|qualify|only £)\b/i.test(
          words.replace("no pension or student loan", ""),
        ),
      ),
    ).toEqual([]);
  });

  it("keeps the kind of leave and the birth out of every line a plan saves", () => {
    expect(
      strings(PLAN_LINE_WORDS).filter((words) =>
        /matern|patern|adopt|baby|birth|leave/i.test(words),
      ),
    ).toEqual([]);
    expect(PLAN_LINE_WORDS).toMatchObject({
      childBenefit: "Child Benefit",
      childcare: "Childcare",
      childCosts: "One-off costs",
    });
  });
});
