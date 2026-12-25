import { describe, expect, it } from "vite-plus/test";
import { PLAN_A_CHANGE, PLAN_STARTER_DETAIL } from "./planAChange.js";
import {
  PLAN_FORM_PROBLEM,
  PLAN_HAVE_CHILD,
  PLAN_MOVE_HOME,
  PLAN_SELF_EMPLOYED,
  planFullWords,
  selfEmployedAssumptions,
  selfEmployedRates,
  selfEmployedPayments,
} from "./planAChangeForms.js";

describe("what a move costs", () => {
  it.each([
    [PLAN_MOVE_HOME.taxLine("Stamp Duty", 2500), "Estimated Stamp Duty: £2,500"],
    [PLAN_MOVE_HOME.worked(200_000, 1169), "A mortgage of £200,000 would be £1,169 a month."],
    [PLAN_MOVE_HOME.upFront(52_500), "Paid in the month you move: £52,500"],
  ])("reads %#", (words, expected) => {
    expect(words).toBe(expected);
  });
});

describe("a plan with no room left", () => {
  it("says a form that makes many changes needs more, and asks to remove one for the rest", () => {
    expect((["haveChild", "selfEmployed"] as const).map(planFullWords)).toEqual([
      PLAN_HAVE_CHILD.full,
      PLAN_HAVE_CHILD.full,
    ]);
    expect(planFullWords("bigCost")).toBe(PLAN_A_CHANGE.full);
  });
});

describe("the tax on new work", () => {
  const none = { years: [], payments: [], firstAfter: null, overpaid: null };

  it("names the tax year a month falls in, April to March", () => {
    expect(
      [null, "2027-03", "2027-04", "2099-04"].map((from) => PLAN_SELF_EMPLOYED.jobFirst(from)),
    ).toEqual([
      "Pay before tax from jobs in the tax year you start",
      "Pay before tax from jobs in the 2026/27 tax year",
      "Pay before tax from jobs in the 2027/28 tax year",
      "Pay before tax from jobs in the 2099/00 tax year",
    ]);
  });

  it("says when each payment leaves, and what the plan does not hold", () => {
    expect(
      selfEmployedPayments({
        ...none,
        payments: [{ month: "2028-01", amount: 2700 }],
        firstAfter: { month: "2029-01", amount: 7337.7 },
      }),
    ).toEqual({
      paid: ["£2,700 in January 2028"],
      notes: [
        "This plan stops before £7,338 is due in January 2029. That payment is not in the plan.",
      ],
    });
    expect(selfEmployedPayments(none).notes).toEqual([PLAN_SELF_EMPLOYED.noPayment]);
    expect(
      selfEmployedPayments({ ...none, overpaid: { month: "2029-01", amount: 1931.8 } }).notes,
    ).toContain(
      "By January 2029 the payments already made come to £1,932 more than the tax. The plan does not show this as money in.",
    );
  });

  it("names the rates and an assumed region apart from what is the same for everyone", () => {
    const notes = {
      taxYear: "2026/27",
      announced: false,
      region: "Assumed.",
      onAccountFrom: 1000,
    } as const;
    expect([...selfEmployedRates(null), ...selfEmployedAssumptions(null)]).toEqual([]);
    expect(selfEmployedRates(notes)).toEqual(["Every year uses the 2026/27 rates.", "Assumed."]);
    expect(selfEmployedAssumptions(notes)).toEqual([
      PLAN_SELF_EMPLOYED.onAccount(1000),
      ...PLAN_SELF_EMPLOYED.assumes,
    ]);
  });
});

describe("the advice policy's words on a starter's form", () => {
  const strings = (value: unknown): Array<string> => {
    if (typeof value === "string") {
      return [value];
    }
    return typeof value === "object" && value !== null ? Object.values(value).flatMap(strings) : [];
  };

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

  it("states the tax on new work without judging it, naming a benefit or giving a deadline", () => {
    const work = strings([
      PLAN_SELF_EMPLOYED,
      ...[selfEmployedRates, selfEmployedAssumptions].map((lines) =>
        lines({ taxYear: "2027/28", announced: true, region: null, onAccountFrom: 1000 }),
      ),
      PLAN_SELF_EMPLOYED.payment(900, "2028-07"),
      PLAN_SELF_EMPLOYED.after(900, "2028-07"),
      PLAN_SELF_EMPLOYED.overpaid(900, "2028-07"),
      PLAN_FORM_PROBLEM.taxRates,
      PLAN_STARTER_DETAIL.selfEmployed,
    ]);
    expect(work).toContain("The 2027/28 rates are announced and are not yet law.");
    expect(
      work.filter((words) =>
        /\b(better|worse|afford|worth|risk|safe|quit|limited company|redundancy|should|benefits?|register|VAT|deadline|target|credit)\b/i.test(
          words,
        ),
      ),
    ).toEqual([]);
  });
});
