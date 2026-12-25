import { describe, expect, it } from "vite-plus/test";
import { planHasRoomFor } from "./plan-changes.js";
import {
  bigCostTotal,
  lastPlanMonth,
  planDraftChanges,
  planDraftProblems,
} from "./plan-starters.js";
import type { PlanStarterDraft } from "./plan-starters.js";
import { CHILD_WORDS } from "./testing/childWords.js";
import { MOVE_WORDS } from "./testing/moveWords.js";
import { SELF_EMPLOYED_WORDS } from "./testing/selfEmployedWords.js";

const thisMonth = "2027-01";
const RENT = { ref: { entryId: "rent" }, name: "Rent" };
const PAY = { ref: { link: "take_home" as const }, name: "Take-home pay" };

function changesOf(draft: PlanStarterDraft) {
  let next = 0;
  return planDraftChanges(draft, {
    thisMonth,
    newId: () => `id${++next}`,
    words: {
      firstPayment: (name) => `${name} first payment`,
      monthlyPayments: (name) => `${name} monthly payments`,
      stillIn: "Money still coming in",
      ...MOVE_WORDS,
      ...SELF_EMPLOYED_WORDS,
      ...CHILD_WORDS,
      extraMoney: "Extra money",
      lineName: ({ name }) => name,
    },
  });
}
type Draft<S> = Extract<PlanStarterDraft, { starter: S }>;

const bigCost = (over: Partial<Draft<"bigCost">> = {}): Draft<"bigCost"> => ({
  starter: "bigCost",
  name: " Car ",
  month: "2027-04",
  way: "once",
  amount: 4000,
  monthly: null,
  payments: null,
  ...over,
});
const monthly = { way: "monthly", amount: 1000, monthly: 250, payments: 12 } as const;

describe("a big cost", () => {
  const spending = {
    kind: "add",
    category: "expenses",
    isIncome: false,
    isEssential: false,
    frequency: "monthly",
  };

  it("paid in one go is one line in one month", () => {
    expect(changesOf(bigCost())).toEqual([
      {
        ...spending,
        id: "id1",
        name: "Car",
        amount: 4000,
        startMonth: "2027-04",
        endMonth: "2027-04",
      },
    ]);
    expect(bigCostTotal(bigCost())).toBe(4000);
  });

  it("paid monthly starts the month after the amount paid now", () => {
    expect(changesOf(bigCost(monthly))).toEqual([
      {
        ...spending,
        id: "id1",
        name: "Car first payment",
        amount: 1000,
        startMonth: "2027-04",
        endMonth: "2027-04",
      },
      {
        ...spending,
        id: "id2",
        name: "Car monthly payments",
        amount: 250,
        startMonth: "2027-05",
        endMonth: "2028-04",
      },
    ]);
    // 1,000 + 12 x 250 = 4,000.
    expect(bigCostTotal(bigCost(monthly))).toBe(4000);
  });

  it("with nothing paid now starts its payments in the month picked", () => {
    expect(changesOf(bigCost({ ...monthly, amount: 0, payments: 1 }))).toEqual([
      {
        ...spending,
        id: "id1",
        name: "Car monthly payments",
        amount: 250,
        startMonth: "2027-04",
        endMonth: "2027-04",
      },
    ]);
  });

  it("has neither way picked for the person, and needs one", () => {
    expect(planDraftProblems(bigCost({ way: null }), thisMonth)).toEqual(["way"]);
    expect(changesOf(bigCost({ way: null }))).toBeNull();
    expect(bigCostTotal(bigCost({ way: null }))).toBeNull();
  });

  it("names every field that is missing or wrong, in the form's order", () => {
    const empty = bigCost({ name: " ", month: null, amount: null, way: "monthly" });
    expect(planDraftProblems(empty, thisMonth)).toEqual([
      "name",
      "from",
      "amount",
      "monthly",
      "payments",
    ]);
    expect(planDraftProblems(bigCost({ amount: 0 }), thisMonth)).toEqual(["amount"]);
    expect(planDraftProblems(bigCost({ ...monthly, amount: 0 }), thisMonth)).toEqual([]);
    expect(planDraftProblems(bigCost({ ...monthly, amount: -1 }), thisMonth)).toEqual(["amount"]);
    expect(planDraftProblems(bigCost({ ...monthly, monthly: 0 }), thisMonth)).toEqual(["monthly"]);
    for (const payments of [0, 1.5]) {
      expect(planDraftProblems(bigCost({ ...monthly, payments }), thisMonth)).toEqual(["payments"]);
    }
    expect(bigCostTotal(bigCost({ ...monthly, payments: null }))).toBeNull();
    expect(bigCostTotal(bigCost({ ...monthly, monthly: null }))).toBeNull();
  });
});

const stop = (from: string | null, to: string | null = null): PlanStarterDraft => ({
  starter: "stopLine",
  line: RENT,
  from,
  to,
});

describe("the months a change can name", () => {
  it("run from this month to the last of the plan's 24", () => {
    expect(lastPlanMonth(thisMonth)).toBe("2028-12");
    expect(planDraftProblems(stop("2027-01"), thisMonth)).toEqual([]);
    expect(planDraftProblems(stop("2028-12"), thisMonth)).toEqual([]);
    expect(planDraftProblems(stop("2026-12"), thisMonth)).toEqual(["from"]);
    expect(planDraftProblems(stop("2029-01"), thisMonth)).toEqual(["from"]);
    expect(planDraftProblems(stop(null), thisMonth)).toEqual(["from"]);
  });

  it("end in the first month or later", () => {
    expect(planDraftProblems(stop("2027-03", "2027-03"), thisMonth)).toEqual([]);
    expect(planDraftProblems(stop("2027-03", "2027-02"), thisMonth)).toEqual(["to"]);
    expect(planDraftProblems(stop("2027-03", "2029-01"), thisMonth)).toEqual(["to"]);
  });
});

describe("a spell of lower pay", () => {
  const draft: Draft<"lowerPay"> = {
    starter: "lowerPay",
    line: PAY,
    amount: 1500,
    from: "2027-04",
    to: "2027-09",
  };

  it("is a new monthly amount on the pay line for those months", () => {
    expect(changesOf(draft)).toEqual([
      {
        id: "id1",
        kind: "amount",
        line: { link: "take_home" },
        lineName: "Take-home pay",
        to: { amount: 1500, frequency: "monthly" },
        fromMonth: "2027-04",
        toMonth: "2027-09",
      },
    ]);
  });

  it("can be nothing, and has to be typed", () => {
    expect(planDraftProblems({ ...draft, amount: 0 }, thisMonth)).toEqual([]);
    expect(planDraftProblems({ ...draft, amount: -1 }, thisMonth)).toEqual(["amount"]);
    expect(planDraftProblems({ ...draft, line: null, amount: null }, thisMonth)).toEqual([
      "line",
      "amount",
    ]);
  });
});

describe("income that stops", () => {
  const draft: Draft<"incomeStopped"> = {
    starter: "incomeStopped",
    lines: [PAY, { ref: { entryId: "side" }, name: "Side work" }],
    stillIn: 400,
    from: "2027-03",
    to: null,
  };

  it("stops each line picked and adds what would still come in", () => {
    expect(changesOf(draft)).toEqual([
      {
        id: "id1",
        kind: "stop",
        line: { link: "take_home" },
        lineName: "Take-home pay",
        fromMonth: "2027-03",
        toMonth: null,
      },
      {
        id: "id2",
        kind: "stop",
        line: { entryId: "side" },
        lineName: "Side work",
        fromMonth: "2027-03",
        toMonth: null,
      },
      {
        id: "id3",
        kind: "add",
        name: "Money still coming in",
        category: "income",
        isIncome: true,
        isEssential: true,
        amount: 400,
        frequency: "monthly",
        startMonth: "2027-03",
        endMonth: null,
      },
    ]);
  });

  it("adds no line when nothing would come in", () => {
    for (const stillIn of [null, 0]) {
      expect(changesOf({ ...draft, stillIn })?.map(({ kind }) => kind)).toEqual(["stop", "stop"]);
    }
    expect(planDraftProblems({ ...draft, lines: [], stillIn: -1 }, thisMonth)).toEqual([
      "line",
      "amount",
    ]);
  });
});

describe("a cost that went up", () => {
  const draft: Draft<"costUp"> = {
    starter: "costUp",
    line: RENT,
    by: "percent",
    value: 5,
    frequency: "weekly",
    from: "2027-06",
    to: null,
  };

  it("takes a percentage or a new amount", () => {
    const change = {
      id: "id1",
      kind: "amount",
      line: { entryId: "rent" },
      lineName: "Rent",
      fromMonth: "2027-06",
      toMonth: null,
    };
    expect(changesOf(draft)).toEqual([{ ...change, to: { percent: 5 } }]);
    expect(changesOf({ ...draft, by: "amount", value: 240 })).toEqual([
      { ...change, to: { amount: 240, frequency: "weekly" } },
    ]);
  });

  it("needs a value above 0, and a percentage no higher than the most a plan holds", () => {
    expect(planDraftProblems({ ...draft, value: 0 }, thisMonth)).toEqual(["value"]);
    expect(planDraftProblems({ ...draft, value: null }, thisMonth)).toEqual(["value"]);
    expect(planDraftProblems({ ...draft, value: 1000 }, thisMonth)).toEqual([]);
    expect(planDraftProblems({ ...draft, value: 1000.01 }, thisMonth)).toEqual(["value"]);
    expect(planDraftProblems({ ...draft, by: "amount", value: 1200 }, thisMonth)).toEqual([]);
  });
});

describe("any other change", () => {
  const add: Draft<"addLine"> = {
    starter: "addLine",
    name: " Nursery ",
    category: "bills",
    isIncome: false,
    isEssential: true,
    amount: 70,
    frequency: "weekly",
    from: "2027-09",
    to: "2028-07",
  };

  it("adds a line as typed, or one paid once in its first month", () => {
    const line = {
      id: "id1",
      kind: "add",
      name: "Nursery",
      category: "bills",
      isIncome: false,
      isEssential: true,
      amount: 70,
      startMonth: "2027-09",
    };
    expect(changesOf(add)).toEqual([{ ...line, frequency: "weekly", endMonth: "2028-07" }]);
    expect(changesOf({ ...add, frequency: "once" })).toEqual([
      { ...line, frequency: "monthly", endMonth: "2027-09" },
    ]);
    expect(planDraftProblems({ ...add, name: "", amount: 0 }, thisMonth)).toEqual([
      "name",
      "amount",
    ]);
  });

  it("changes or stops the line picked", () => {
    const about = {
      id: "id1",
      line: { entryId: "rent" },
      lineName: "Rent",
      fromMonth: "2027-06",
      toMonth: null,
    };
    const months = { from: "2027-06", to: null };
    expect(
      changesOf({
        starter: "changeLine",
        line: RENT,
        amount: 10_800,
        frequency: "annual",
        ...months,
      }),
    ).toEqual([{ ...about, kind: "amount", to: { amount: 10_800, frequency: "annual" } }]);
    expect(changesOf({ starter: "stopLine", line: RENT, ...months })).toEqual([
      { ...about, kind: "stop" },
    ]);
  });
});

it("a plan holds at most 20 changes", () => {
  const [change] = changesOf(bigCost()) ?? [];
  const some = (count: number) =>
    Array.from({ length: count }, () => change).flatMap((c) => c ?? []);
  expect(planHasRoomFor(some(19), some(1))).toBe(true);
  expect(planHasRoomFor(some(19), some(2))).toBe(false);
});
