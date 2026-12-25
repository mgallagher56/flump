import { describe, expect, it } from "vite-plus/test";
import type { BudgetEntryItem } from "./ai-context-pack.js";
import { comparePlan } from "./plan-comparison.js";
import { emptyPlanDraft } from "./plan-drafts.js";
import { PLAN_STARTERS } from "./plan-starter-names.js";
import { planDraftChanges, planDraftProblems } from "./plan-starters.js";
import { emptyTryDraft, fitsTry, PLAN_TRIES, tryDraftOnSaved, tryResult } from "./plan-try.js";
import type { PlanTry, TryDraft } from "./plan-try.js";
import { CHILD_WORDS } from "./testing/childWords.js";
import { MOVE_WORDS } from "./testing/moveWords.js";
import { SELF_EMPLOYED_WORDS } from "./testing/selfEmployedWords.js";

const thisMonth = "2027-01";

const line = (over: Partial<BudgetEntryItem> & { id: string }): BudgetEntryItem => ({
  category: "expenses",
  name: over.id,
  amount: 0,
  frequency: "monthly",
  isIncome: false,
  isEssential: false,
  ...over,
});

const LINES = [
  line({ id: "pay", category: "income", amount: 2400, isIncome: true, isEssential: true }),
  line({ id: "rent", category: "housing", amount: 1500, isEssential: true }),
  line({ id: "gym", amount: 50 }),
  line({ id: "rainy", category: "savings", amount: 200 }),
  line({
    id: "sofa",
    amount: 900,
    frequency: "annual",
    oneOff: true,
    startMonth: "2027-01",
    endMonth: "2027-06",
    ownership: "joint",
    sharePercent: 50,
  }),
];
const picked = (id: string) => ({ ref: { entryId: id }, name: id });

const draftOf = (option: PlanTry, over: Partial<TryDraft> = {}): TryDraft => ({
  ...emptyTryDraft(option),
  ...over,
});

const saved = (draft: TryDraft) => tryDraftOnSaved(draft, LINES);

function changesOf(draft: TryDraft) {
  let next = 0;
  return planDraftChanges(saved(draft), {
    thisMonth,
    newId: () => `id${++next}`,
    words: {
      firstPayment: String,
      monthlyPayments: String,
      stillIn: "",
      extraMoney: "Extra money",
      lineName: ({ name }) => name,
      ...MOVE_WORDS,
      ...SELF_EMPLOYED_WORDS,
      ...CHILD_WORDS,
    },
  });
}

function resultOf(draft: TryDraft, lines = LINES) {
  const comparison = comparePlan({ lines, savings: 5000, thisMonth }, changesOf(draft) ?? []);
  return tryResult(draft.option, comparison.periods[0]);
}

const FINISHED: Record<PlanTry, TryDraft> = {
  newAmount: draftOf("newAmount", { line: picked("gym"), amount: 30, from: "2027-03" }),
  pause: draftOf("pause", { line: picked("gym"), from: "2027-03", to: "2027-05" }),
  setAside: draftOf("setAside", { line: picked("rainy"), amount: 300, from: "2027-03" }),
  moveOneOff: draftOf("moveOneOff", { line: picked("sofa"), from: "2027-09" }),
  extraMoney: draftOf("extraMoney", { amount: 100, from: "2027-02", to: "2027-04" }),
};

const withoutEnd = (option: PlanTry) =>
  planDraftProblems(saved({ ...FINISHED[option], to: null }), thisMonth);

const problems = (from: string, to: string | null) =>
  planDraftProblems({ ...FINISHED.pause, from, to }, thisMonth);

const offered = (option: PlanTry, lines = LINES) =>
  lines.filter((one) => fitsTry(one, option, [])).map(({ id }) => id);

describe("things you could try", () => {
  it("keeps one order and stays out of the plan's own list", () => {
    expect(PLAN_TRIES).toEqual(["newAmount", "pause", "setAside", "moveOneOff", "extraMoney"]);
    expect(PLAN_STARTERS).not.toContain("tryOne");
    expect(emptyPlanDraft("addLine", null).starter).toBe("addLine");
  });

  it.each(PLAN_TRIES)("%s starts with nothing picked or typed", (option) => {
    expect(emptyTryDraft(option)).toMatchObject({ line: null, amount: null, from: null, to: null });
    expect(planDraftProblems(emptyTryDraft(option), thisMonth).length).toBeGreaterThan(1);
    expect(changesOf(emptyTryDraft(option))).toBeNull();
  });

  it("asks for the last month of a pause and of extra money only", () => {
    expect(PLAN_TRIES.map(withoutEnd)).toEqual([[], ["to"], [], [], ["to"]]);
  });

  it("refuses months outside the plan and in the wrong order", () => {
    expect(problems("2026-12", "2027-02")).toEqual(["from"]);
    expect(problems("2027-05", "2027-04")).toEqual(["to"]);
    expect(problems("2027-05", "2029-01")).toEqual(["to"]);
  });

  it("lets a cost go to nothing, and asks for some extra money", () => {
    expect(planDraftProblems({ ...FINISHED.newAmount, amount: 0 }, thisMonth)).toEqual([]);
    expect(planDraftProblems({ ...FINISHED.extraMoney, amount: 0 }, thisMonth)).toEqual(["amount"]);
  });
});

describe("the lines an option offers", () => {
  it("leaves out money in, Essential costs and the other kinds of line", () => {
    expect(PLAN_TRIES.map((option) => offered(option))).toEqual([
      ["gym"],
      ["gym"],
      ["rainy"],
      ["sofa"],
      [],
    ]);
  });

  it("leaves out an Essential one-off cost and a line made from saved details", () => {
    const essential = LINES.map((one) => ({ ...one, isEssential: true }));
    expect(offered("moveOneOff", essential)).toEqual([]);
    const linked = line({ id: "home", linked: "housing" });
    expect(offered("newAmount", [linked])).toEqual([]);
  });

  it.each([
    "Car loan",
    "Credit cards",
    "Buy now, pay later",
    "Sofa finance",
    "Workplace pension",
    "SIPP",
    "Stocks and shares",
    "ISA",
    "Investing",
    "Pet insurance",
    "Life assurance",
    "Overdraft",
    "Remortgage",
    "Refinanced van",
    "Financed laptop",
    "Credit-card",
    "Buy-now-pay-later",
    "Invested",
    "Cash Isa",
    "lisa",
    "Lisa",
    "ISA's",
    "My LISA's",
    "Car finances",
    "Hire purchases",
    "Borrowings",
    "Insurances",
    "Investor club",
  ])("leaves out %s, as a name or a category", (name) => {
    expect(offered("newAmount", [line({ id: "a", name })])).toEqual([]);
    expect(offered("pause", [line({ id: "a", category: name })])).toEqual([]);
    expect(offered("setAside", [line({ id: "a", name, category: "savings" })])).toEqual([]);
  });

  it.each([
    "Spotify Premium",
    "Holiday fund",
    "Visa trip",
    "Loaned bike",
    "Lisa's birthday",
    "Isa’s birthday",
  ])("offers %s", (name) => {
    expect(offered("newAmount", [line({ id: "a", name })])).toEqual(["a"]);
  });

  it("leaves out a savings line paid into a pension, ISA or investment account", () => {
    const saver = line({ id: "a", name: "Mine", category: "savings", linkAccountId: "acc" });
    const fits = (over: { type: string; name?: string; accountSubtype?: string }) =>
      fitsTry(saver, "setAside", [{ id: "acc", name: "Mine", balance: 0, ...over }]);
    expect(fits({ type: "Saving", accountSubtype: "easy_access" })).toBe(true);
    expect(fits({ type: "Pension" })).toBe(false);
    expect(fits({ type: "Investment" })).toBe(false);
    expect(fits({ type: "Saving", accountSubtype: "cash_isa" })).toBe(false);
    expect(fits({ type: "Saving", name: "Mortgage pot" })).toBe(false);
  });
});

describe("what an option changes", () => {
  it("writes the plan's own kinds of change", () => {
    expect(changesOf(FINISHED.newAmount)).toEqual([
      {
        id: "id1",
        kind: "amount",
        line: { entryId: "gym" },
        lineName: "gym",
        to: { amount: 30, frequency: "monthly" },
        fromMonth: "2027-03",
        toMonth: null,
      },
    ]);
    expect(changesOf(FINISHED.pause)).toMatchObject([
      { kind: "stop", fromMonth: "2027-03", toMonth: "2027-05" },
    ]);
    expect(changesOf(FINISHED.extraMoney)).toMatchObject([
      { kind: "add", name: "Extra money", category: "income", isIncome: true, amount: 100 },
    ]);
  });

  it("moves a one-off cost at the person's share", () => {
    // Half of 900 = 450.
    expect(changesOf(FINISHED.moveOneOff)).toMatchObject([
      { kind: "stop", line: { entryId: "sofa" }, fromMonth: "2027-01", toMonth: null },
      {
        kind: "add",
        name: "sofa",
        category: "expenses",
        amount: 450,
        startMonth: "2027-09",
        endMonth: "2027-09",
      },
    ]);
  });

  it("asks again when the cost being moved has left the budget", () => {
    const gone = tryDraftOnSaved(
      { ...FINISHED.moveOneOff, oneOff: { amount: 450, category: "expenses" } },
      [],
    );
    expect(planDraftProblems(gone, thisMonth)).toEqual(["line"]);
  });

  // Yours: 2,400 - 1,500 - 50 - 200 = 650 a month. 12 x 650 = 7,800, less 450 for the sofa = 7,350.
  const yours = 7350;

  it("shows left over alone for a cost and for money in", () => {
    // 20 less for March to December, 10 months = 200.
    expect(resultOf(FINISHED.newAmount)).toEqual({
      to: "2027-12",
      setAside: null,
      leftOver: { status: "known", yours, withPlan: 7550 },
    });
    // 3 months x 50 = 150.
    expect(resultOf(FINISHED.pause).leftOver).toEqual({ status: "known", yours, withPlan: 7500 });
    // 3 months x 100 = 300.
    expect(resultOf(FINISHED.extraMoney).leftOver).toMatchObject({ withPlan: 7650 });
  });

  it("shows both figures for the amount set aside", () => {
    // From February: 200 + 10 x 300 = 3,200 beside 11 x 200 = 2,200. 1,000 less is left over.
    expect(resultOf(FINISHED.setAside)).toMatchObject({
      setAside: { status: "known", yours: 2200, withPlan: 3200 },
      leftOver: { status: "known", yours, withPlan: 6350 },
    });
  });

  it("moves nothing within the year, and the whole cost out of it", () => {
    expect(resultOf(FINISHED.moveOneOff).leftOver).toMatchObject({ withPlan: yours });
    expect(resultOf({ ...FINISHED.moveOneOff, from: "2028-02" }).leftOver).toMatchObject({
      withPlan: 7800,
    });
  });

  it("says when there is no money in, and when a line is not set", () => {
    const noPay = LINES.filter(({ isIncome }) => !isIncome);
    expect(resultOf(FINISHED.setAside, noPay)).toMatchObject({
      setAside: { status: "known", yours: 2200 },
      leftOver: { status: "noIncome" },
    });
    const unset = [...LINES, line({ id: "x", linked: "savings", notSet: true })];
    expect(resultOf(FINISHED.newAmount, unset)).toMatchObject({
      setAside: null,
      leftOver: { status: "notSet" },
    });
  });
});
