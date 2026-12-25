import { describe, expect, it } from "vite-plus/test";
import { selectParentalLeavePlan } from "./parental-leave-plan.js";
import { selectPayPage } from "./pay-page.js";
import type { PayPage } from "./pay-page.js";
import type { StoredProfile } from "./picture/input.js";
import type { PlanChange } from "./plan-change.js";
import {
  emptyPlanDraft,
  planDraftOf,
  planDraftOnSaved,
  planFormChanges,
  planFormProblems,
} from "./plan-drafts.js";
import {
  childBenefitRuns,
  childPayAssumptions,
  childPayRuns,
  haveChildChanges,
  isChildPayTyped,
  joinedMonths,
  joinsChildPayMonths,
  MAX_LEAVE_CHANGES,
  maxChildWeeksOff,
  sharedWeeksLeft,
  withChildLeaveType,
  withChildPayLine,
} from "./plan-have-child.js";
import type { ChildPay, HaveChildDraft } from "./plan-have-child.js";
import { planDraftProblems } from "./plan-starters.js";
import type { PlanDraftWords } from "./plan-starters.js";
import { CHILD_WORDS } from "./testing/childWords.js";
import { MOVE_WORDS } from "./testing/moveWords.js";
import { SELF_EMPLOYED_WORDS } from "./testing/selfEmployedWords.js";

const PROFILE: StoredProfile = {
  employmentType: "employed",
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 0,
  isSalarySacrifice: false,
};
const payPage = (over: StoredProfile = {}, annualSalary: number | null = 31_200): PayPage =>
  selectPayPage({ profile: { ...PROFILE, ...over }, annualSalary, taxYear: "2026/27" });
const uk = payPage();
const abroad = selectPayPage({
  profile: { country: "IE" },
  annualSalary: null,
  taxYear: "2026/27",
});

const PAY = { ref: { link: "take_home" as const }, name: "Take-home pay" };
const OTHER = { ref: { entryId: "other" }, name: "Sam's pay" };
const lines = (joint: ReadonlyArray<string> = []) =>
  ["take_home", "other"].map((id) => {
    const line = {
      id,
      name: id,
      category: "income",
      amount: 2000,
      frequency: "monthly",
      isIncome: true,
      isEssential: true,
      ownership: joint.includes(id) ? "joint" : "sole",
    };
    return id === "take_home" ? { ...line, linked: "take_home" as const } : line;
  });

const isChild = (draft: { starter: string }): draft is HaveChildDraft =>
  draft.starter === "haveChild";
const opened = (page: PayPage | null = uk): HaveChildDraft => {
  const draft = emptyPlanDraft("haveChild", page);
  if (!isChild(draft)) {
    throw new Error("The wrong form opened.");
  }
  return draft;
};
const worked = (draft: HaveChildDraft, page = uk, joint: ReadonlyArray<string> = []) => {
  const next = planDraftOnSaved(draft, page, lines(joint));
  if (!isChild(next)) {
    throw new Error("The wrong form came back.");
  }
  return next;
};
const leaveOf = (
  type: NonNullable<ChildPay["leave"]["type"]>,
  weeksOff: number,
  over: Partial<ChildPay["leave"]> = {},
) => ({ ...withChildLeaveType(type), weeksOff, ...over });
const both = (mine: ChildPay["leave"], second: ChildPay["leave"]) => {
  const draft = opened();
  return worked({
    ...draft,
    whose: "both",
    benefit: "no",
    mine: { ...draft.mine, line: PAY, from: "2027-05", leave: mine },
    second: { ...draft.second, line: OTHER, from: "2027-05", leave: second, salary: 40_000 },
  });
};
const NOW = "2027-01";
const LAST = "2028-12";
const WORDS: PlanDraftWords = {
  firstPayment: (name) => name,
  monthlyPayments: (name) => name,
  stillIn: "",
  ...MOVE_WORDS,
  ...SELF_EMPLOYED_WORDS,
  ...CHILD_WORDS,
  extraMoney: "Extra money",
  lineName: ({ name }) => name,
};
const problems = (draft: HaveChildDraft) => planDraftProblems(draft, NOW);
const changesOf = (draft: HaveChildDraft): Array<PlanChange> => {
  let next = 0;
  return haveChildChanges(draft, LAST, () => `id${++next}`, CHILD_WORDS);
};

const extra = (weeks: number | null, percent: number | null) =>
  leaveOf("maternity", 39, {
    employerPaysMore: true,
    employerPay: [
      { weeks: null, percent: 50 },
      { weeks, percent },
    ],
  });

const months = (...pay: Array<number>) =>
  pay.map((amount, i) => ({ month: `2027-0${i + 1}`, pay: amount }));

describe("having a child", () => {
  it("opens with nothing picked or typed", () => {
    const { mine, second, ukRules, starter, ...rest } = opened();
    expect([starter, ukRules, mine.worksOut, second.worksOut]).toEqual([
      "haveChild",
      true,
      true,
      true,
    ]);
    expect(new Set(Object.values(rest))).toEqual(new Set([null]));
    for (const pay of [mine, second]) {
      expect([pay.line, pay.salary, pay.from, pay.to, pay.amount, pay.leave.type]).toEqual(
        Array(6).fill(null),
      );
      expect([pay.leave.weeksOff, pay.leave.employerPaysMore]).toEqual([null, false]);
    }
    expect(problems(opened())).toEqual(["whose", "benefit"]);
  });

  it("saves the leave pay sums' own months, as amounts on the pay line and nothing else", () => {
    const draft = opened();
    const done = worked({
      ...draft,
      whose: "mine",
      benefit: "no",
      mine: { ...draft.mine, line: PAY, from: "2027-05", leave: leaveOf("maternity", 39) },
    });
    const plan = selectParentalLeavePlan(
      uk,
      { type: "maternity", startMonth: "2027-05", weeksOff: 39 },
      "2027-05-01",
    );
    expect(done.mine.plan).toEqual(plan);
    expect(problems(done)).toEqual([]);
    const changes = changesOf(done);
    expect(changes.length).toBeLessThanOrEqual(MAX_LEAVE_CHANGES);
    let total = 0;
    for (const { from, months, amount } of childPayRuns(done, "mine")) {
      expect(changes).toContainEqual(
        expect.objectContaining({
          kind: "amount",
          line: PAY.ref,
          lineName: PAY.name,
          fromMonth: from,
          to: { amount, frequency: "monthly" },
        }),
      );
      total += months * amount;
    }
    expect(Math.round(total)).toBe(plan?.totals.pay);
    expect(JSON.stringify(changes)).not.toMatch(/matern|leave|weeks/i);
  });

  it("works out the second parent's pay from the salary typed, with no pension or student loan", () => {
    const { second } = both(leaveOf("maternity", 39), leaveOf("paternity", 2));
    const page = payPage({}, 40_000);
    expect(second.plan).toEqual(
      selectParentalLeavePlan(
        page,
        { type: "paternity", startMonth: "2027-05", weeksOff: 2 },
        "2027-05-01",
      ),
    );
  });

  it("holds maternity and shared parental leave to 52 weeks off and 39 paid between them", () => {
    const fits = both(leaveOf("maternity", 30), leaveOf("sharedParental", 22));
    // 52 - 30 = 22 weeks off and 39 - 30 = 9 weeks paid are left.
    expect(sharedWeeksLeft(fits, "second")).toEqual({ off: 22, paid: 9 });
    expect(sharedWeeksLeft(fits, "mine")).toBeNull();
    expect(problems(fits)).toEqual([]);
    // 9 paid weeks from 1 May end on 2 July, so paid days in August = 0 of 31.
    expect(fits.second.plan?.months.find(({ month }) => month === "2027-08")?.unpaidDays).toBe(31);
    expect(problems(both(leaveOf("maternity", 30), leaveOf("sharedParental", 23)))).toEqual([
      "secondWeeks",
    ]);
  });

  it("gives the weeks left to whichever parent shares, and to the second when both do", () => {
    const mineShares = both(leaveOf("sharedParental", 13), leaveOf("adoption", 40));
    // 52 - 40 = 12.
    expect(maxChildWeeksOff(mineShares, "mine")).toBe(12);
    expect(problems(mineShares)).toEqual(["mineWeeks"]);
    const bothShare = both(leaveOf("sharedParental", 30), leaveOf("sharedParental", 20));
    // Up to 50 off and 37 paid: 50 - 30 = 20 and 37 - 30 = 7.
    expect(sharedWeeksLeft(bothShare, "second")).toEqual({ off: 20, paid: 7 });
    expect(problems(bothShare)).toEqual([]);
  });

  it("shares nothing with paternity leave and blocks no pair of kinds", () => {
    expect(
      sharedWeeksLeft(both(leaveOf("paternity", 2), leaveOf("sharedParental", 50)), "second"),
    ).toBe(null);
    expect(problems(both(leaveOf("maternity", 52), leaveOf("maternity", 52)))).toEqual([]);
  });

  it("asks for the whole take-home of a joint line, and never the same line twice", () => {
    const draft = both(leaveOf("maternity", 39), leaveOf("paternity", 2));
    const joint = worked(draft, uk, ["take_home"]);
    expect([joint.mine.worksOut, joint.mine.plan, joint.second.worksOut]).toEqual([
      false,
      null,
      true,
    ]);
    expect(problems(joint)).toEqual(["mineAmount"]);
    expect(problems(withChildPayLine(draft, "second", PAY))).toContain("secondLine");
  });

  it("drops pay typed for a line when another is picked", () => {
    const draft = opened(payPage({}, null));
    const typed = { ...draft, mine: { ...draft.mine, line: PAY, amount: 900 } };
    expect(withChildPayLine(typed, "mine", OTHER).mine).toMatchObject({
      line: OTHER,
      amount: null,
    });
  });

  it("asks for typed pay when a year's tax rates are not published", () => {
    const draft = opened();
    const scottish = worked(
      {
        ...draft,
        whose: "mine",
        benefit: "no",
        mine: { ...draft.mine, line: PAY, from: "2027-05", leave: leaveOf("maternity", 39) },
      },
      payPage({ taxRegion: "SCOTLAND" }),
    );
    expect([scottish.mine.plan?.basis, isChildPayTyped(scottish.mine)]).toEqual([
      "before-tax",
      true,
    ]);
    expect(problems(scottish)).toEqual(["mineAmount"]);
    const typed = { ...scottish, mine: { ...scottish.mine, amount: 900, to: "2028-01" } };
    expect(changesOf(typed)).toEqual([
      expect.objectContaining({ to: { amount: 900, frequency: "monthly" }, toMonth: "2028-01" }),
    ]);
  });

  it("checks the employer's own pay and the allowance", () => {
    expect(problems(both(extra(null, null), leaveOf("paternity", 2)))).toEqual(["mineWeeks1"]);
    expect(problems(both(extra(4, 101), leaveOf("maternityAllowance", 10)))).toEqual([
      "mineWeeks1",
      "minePercent2",
      "secondAllowance",
    ]);
  });

  it("lets go of a kind of leave the saved pay no longer has", () => {
    const draft = both(leaveOf("maternity", 39), leaveOf("maternity", 39));
    const now = worked(draft, payPage({ employmentType: "self-employed" }));
    expect([now.mine.leave.type, now.second.leave.type]).toEqual([null, "maternity"]);
  });
});

describe("joined months", () => {
  it("joins equal neighbours and leaves the rest when they fit", () => {
    expect(joinedMonths(months(900, 900, 500), 3)).toEqual([
      { from: "2027-01", to: "2027-02", months: 2, amount: 900 },
      { from: "2027-03", to: "2027-03", months: 1, amount: 500 },
    ]);
  });

  it("joins the closest neighbours at their average until they fit", () => {
    // 1000 and 1010 are closest: 2010 / 2 = 1005. 400 and 0 stay apart.
    expect(joinedMonths(months(1000, 1010, 400, 0), 3)).toEqual([
      { from: "2027-01", to: "2027-02", months: 2, amount: 1005 },
      { from: "2027-03", to: "2027-03", months: 1, amount: 400 },
      { from: "2027-04", to: "2027-04", months: 1, amount: 0 },
    ]);
    expect(joinedMonths([], 3)).toEqual([]);
  });

  it("joins the pay of two parents only when both need more changes than fit", () => {
    const alone = both(leaveOf("maternity", 52), leaveOf("paternity", 2));
    expect(joinsChildPayMonths(alone, "mine")).toBe(false);
    expect(childPayRuns(alone, "mine").length).toBeGreaterThan(7);
    const crowded = both(leaveOf("adoption", 52), leaveOf("maternity", 52));
    const counts = (["mine", "second"] as const).map((one) => childPayRuns(crowded, one).length);
    expect(Math.max(...counts)).toBeGreaterThan(1);
    expect((counts[0] ?? 0) + (counts[1] ?? 0)).toBeLessThanOrEqual(MAX_LEAVE_CHANGES);
  });

  it("says when any month in a stretch is not its average, the first one included or not", () => {
    const base = both(leaveOf("maternity", 52), leaveOf("maternity", 52));
    const paid = (...pay: Array<number>): HaveChildDraft => {
      const plan = base.mine.plan;
      const [first] = plan?.months ?? [];
      if (!plan || !first) {
        throw new Error("No plan.");
      }
      const at = pay.map((amount, i) => ({
        ...first,
        month: `2027-${String(i + 1).padStart(2, "0")}`,
        pay: amount,
      }));
      const second = at.map((m, i) => ({ ...m, pay: 100 * i }));
      return {
        ...base,
        mine: { ...base.mine, plan: { ...plan, basis: "take-home", months: at } },
        second: { ...base.second, plan: { ...plan, basis: "take-home", months: second } },
      };
    };
    const apart = [2000, 3000, 4000, 5000, 6000, 7000];
    // 1000, 1010 and 990 = 3000 / 3 = 1000, the first month's own pay.
    const joined = paid(1000, 1010, 990, ...apart);
    expect(childPayRuns(joined, "mine")[0]).toMatchObject({ months: 3, amount: 1000 });
    expect(joinsChildPayMonths(joined, "mine")).toBe(true);
    expect(joinsChildPayMonths(paid(900, 900, ...apart), "mine")).toBe(false);
  });

  it("keeps the months of leave that run past the two years", () => {
    const draft = opened();
    const late = worked({
      ...draft,
      whose: "mine",
      mine: { ...draft.mine, line: PAY, from: "2028-10", leave: leaveOf("maternity", 52) },
    });
    // 52 weeks from 1 October 2028 = 30 September 2029.
    const changes = changesOf(late);
    expect(changes.at(-1)).toMatchObject({ toMonth: "2029-09" });
    for (const editing of changes) {
      const draft = planDraftOf(editing);
      if (draft.starter !== "changeLine") {
        throw new Error("The wrong form opened.");
      }
      const context = { thisMonth: NOW, editing };
      const edited = { ...draft, amount: 500 };
      expect(planFormProblems(edited, context)).toEqual([]);
      expect(planFormChanges(edited, { ...context, newId: () => "new", words: WORDS })).toEqual([
        { ...editing, to: { amount: 500, frequency: "monthly" } },
      ]);
      if (editing === changes.at(-1)) {
        expect(planFormProblems({ ...draft, to: LAST }, context)).toEqual(["from", "to"]);
      }
    }
  });
});

const counting = (children: number | null, counted: number | null): HaveChildDraft => ({
  ...opened(),
  whose: "neither",
  benefit: "yes",
  children,
  counted,
  benefitFrom: "2027-03",
});

describe("Child Benefit in a plan", () => {
  it("adds a first child at each tax year's rate", () => {
    // 2026/27: 27.05 x 53 weeks / 12 = 119.47. 2027/28: 28.00 x 52 / 12 = 121.33.
    expect(childBenefitRuns(counting(1, 0), LAST).slice(0, 2)).toEqual([
      {
        from: "2027-03",
        to: "2027-03",
        amount: 119.47,
        taxYear: "2026/27",
        weeks: 53,
        latestUsed: false,
        announced: false,
      },
      expect.objectContaining({
        from: "2027-04",
        amount: 121.33,
        taxYear: "2027/28",
        weeks: 52,
        announced: true,
      }),
    ]);
  });

  it("adds a later child at the lower rate and never the children already counted", () => {
    // 17.90 x 53 / 12 = 79.06 in 2026/27.
    expect(childBenefitRuns(counting(1, 2), LAST)[0]?.amount).toBe(79.06);
  });

  it("carries the last published rate on and says so", () => {
    const last = childBenefitRuns(counting(1, 0), LAST).at(-1);
    expect([last?.to, last?.latestUsed]).toEqual([null, true]);
  });

  it("needs both numbers, and no more children than the estimate takes", () => {
    expect(problems(counting(null, null))).toEqual(["children", "counted"]);
    expect(problems(counting(2, 11))).toEqual(["counted"]);
    expect(childBenefitRuns(counting(2, 11), LAST)).toEqual([]);
    expect(problems(counting(1, 11))).toEqual([]);
  });

  it("is money in under its own name", () => {
    expect(changesOf(counting(1, 0))[0]).toMatchObject({
      kind: "add",
      name: "Child Benefit",
      isIncome: true,
      category: "income",
      frequency: "monthly",
      startMonth: "2027-03",
    });
  });
});

describe("the other costs of having a child", () => {
  it("adds childcare and one-off costs in their own months", () => {
    const draft: HaveChildDraft = {
      ...opened(),
      whose: "neither",
      benefit: "no",
      childcare: 800,
      childcareFrom: "2028-02",
      costs: 1200,
      costsMonth: "2027-04",
    };
    expect(problems(draft)).toEqual([]);
    expect(changesOf(draft)).toEqual([
      expect.objectContaining({
        name: "Childcare",
        category: "children",
        isIncome: false,
        isEssential: true,
        amount: 800,
        startMonth: "2028-02",
        endMonth: null,
      }),
      expect.objectContaining({
        name: "One-off costs",
        category: "children",
        amount: 1200,
        startMonth: "2027-04",
        endMonth: "2027-04",
      }),
    ]);
    expect(problems({ ...draft, childcareTo: "2028-01", costsMonth: null })).toEqual([
      "childcareTo",
      "costsMonth",
    ]);
  });

  it("needs at least one change", () => {
    expect(problems({ ...opened(), whose: "neither", benefit: "no" })).toEqual(["childNothing"]);
  });

  it("asks for typed amounts outside the UK and works nothing out", () => {
    const draft = opened(abroad);
    expect([draft.ukRules, draft.mine.worksOut, draft.second.worksOut]).toEqual([
      false,
      false,
      false,
    ]);
    const typed: HaveChildDraft = {
      ...draft,
      whose: "second",
      second: { ...draft.second, line: OTHER, from: "2027-05", to: "2027-09", amount: 700 },
      support: 140,
      benefitFrom: "2027-05",
    };
    expect(problems(typed)).toEqual([]);
    expect(changesOf(typed)).toEqual([
      expect.objectContaining({ kind: "amount", line: OTHER.ref, toMonth: "2027-09" }),
      expect.objectContaining({ name: "Money for children", amount: 140, endMonth: null }),
    ]);
  });

  it("follows a change of country while the form is open", () => {
    const start = opened();
    const here = worked({
      ...start,
      whose: "neither",
      benefit: "yes",
      children: 1,
      counted: 0,
      benefitFrom: "2027-03",
    });
    expect(childBenefitRuns(here, LAST)).not.toEqual([]);
    const abroad = worked(here, payPage({ country: "IE" }));
    expect(abroad).toMatchObject({ ukRules: false, benefit: null, children: null });
    expect(changesOf(abroad)).toEqual([]);
    const back = worked({ ...abroad, support: 100, benefitFrom: "2027-03" }, uk);
    expect(back).toMatchObject({ ukRules: true, support: null, benefitFrom: null });
    expect(problems(back)).toEqual(["benefit"]);
  });

  it("names what the pay takes as read when no region is saved", () => {
    const page = payPage({ taxRegion: null });
    const start = opened(page);
    const draft = { ...start, second: { ...start.second, salary: 40_000 } };
    for (const parent of ["mine", "second"] as const) {
      expect(childPayAssumptions(page, draft, parent).join(" ")).toMatch(/Assuming England/);
    }
    expect(childPayAssumptions(page, start, "second")).toEqual([]);
  });

  it("asks a home move for the other country's tax too", () => {
    const move = emptyPlanDraft("moveHome", uk);
    const gone = planDraftOnSaved(move, payPage({ country: "IE" }), lines());
    expect(gone).toMatchObject({ starter: "moveHome", ukTax: false, tax: null });
    expect(planDraftOnSaved(move, uk, lines())).toBe(move);
  });
});
