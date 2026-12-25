import { SavePlanRequest } from "@flump/api-contract";
import { PLAN_LINE_WORDS } from "@flump/copy/planAChange";
import {
  emptyNextYearDraft,
  emptyPlanDraft,
  nextYearChanges,
  PLAN_STARTERS,
  planDraftChanges,
  planDraftOf,
} from "@flump/finance-engine/plans";
import type { PlanChange } from "@flump/finance-engine/plans";
import { describe, expect, it } from "vite-plus/test";
import { planBasisFrom } from "./planBasis";
import { lineFrequency, linesForStarter, planMonthOptions, samePlanChanges } from "./planDrafts";
import {
  BUDGET_ROWS,
  CAR_CHANGE,
  GYM,
  PAY,
  PAY_STOP,
  PLAN_ROWS,
  RENT_CHANGE,
} from "./plans.fixtures";

const THIS_MONTH = "2027-01";
const { facts, pay } = planBasisFrom(PLAN_ROWS);

describe("Plan next year", () => {
  it("makes a plan the contract takes, also from the longest budget name", () => {
    const party = {
      id: "7d9f1a52-3c0e-4b8a-9f61-2a4b8c1d0e01",
      name: "p".repeat(100),
      category: "expenses",
      amount: 480,
      frequency: "monthly",
      isIncome: false,
      isEssential: false,
      oneOff: true,
      startMonth: "2027-06",
      endMonth: "2027-06",
    } as const;
    const empty = emptyNextYearDraft({ lines: [party], thisMonth: THIS_MONTH }, null);
    const draft = { ...empty, again: empty.rows.oneOffs.map(({ key }) => key) };
    const changes = nextYearChanges(draft, () => crypto.randomUUID(), PLAN_LINE_WORDS);
    expect(changes).toHaveLength(1);
    expect(SavePlanRequest.safeParse({ name: "2028", changes }).error).toBeUndefined();
  });
});

describe("a percentage in Plan next year", () => {
  it("is one the contract takes, with more decimals typed and a later amount in the budget", () => {
    const [, , gym] = BUDGET_ROWS;
    const lines = gym ? [{ ...gym, amountChanges: [{ month: "2028-09", amount: 60 }] }] : [];
    const draft = {
      ...emptyNextYearDraft({ lines, thisMonth: THIS_MONTH }, null),
      rises: { expenses: { percent: 7.555, from: "2028-04", picked: [GYM] } },
    };
    const changes = nextYearChanges(draft, () => crypto.randomUUID(), PLAN_LINE_WORDS);
    expect(changes).toMatchObject([{ to: { percent: 7.56 } }]);
    expect(SavePlanRequest.safeParse({ name: "2028", changes }).error).toBeUndefined();
  });
});

describe("emptyPlanDraft", () => {
  it("suggests nothing for either parent", () => {
    const draft = emptyPlanDraft("haveChild", pay);
    for (const parent of draft.starter === "haveChild" ? [draft.mine, draft.second] : []) {
      const { worksOut, joint, leave, ...typed } = parent;
      expect(new Set(Object.values(typed))).toEqual(new Set([null]));
      expect([leave.type, leave.weeksOff, leave.allowanceWeekly]).toEqual([null, null, null]);
    }
    expect.assertions(4);
  });

  it.each(PLAN_STARTERS)("%s suggests no amount, month, line or way to pay", (starter) => {
    const draft = emptyPlanDraft(starter, pay);
    expect(draft.starter).toBe(starter);
    const left = Object.entries(draft).filter(
      ([key, value]) =>
        ![
          "starter",
          "category",
          "isIncome",
          "isEssential",
          "frequency",
          "joint",
          "worksOut",
          "ukTax",
          "ukRules",
          "mine",
          "second",
          "rates",
          "firstMonths",
        ].includes(key) &&
        value !== null &&
        value !== "" &&
        !(starter === "costUp" && key === "by") &&
        !(Array.isArray(value) && value.length === 0),
    );
    expect(left).toEqual([]);
    expect(
      planDraftChanges(draft, { thisMonth: THIS_MONTH, newId: () => "x", words: PLAN_LINE_WORDS }),
    ).toBeNull();
  });
});

describe("planDraftOf", () => {
  const percent: PlanChange = { ...RENT_CHANGE, to: { percent: 5 }, toMonth: "2027-09" };
  const weekly: PlanChange = {
    ...CAR_CHANGE,
    name: "Clubs",
    isEssential: true,
    frequency: "weekly",
    endMonth: null,
  };
  it.each([
    ["a cost paid once", CAR_CHANGE],
    ["a weekly line", weekly],
    ["a new amount", RENT_CHANGE],
    ["a percentage", percent],
    ["a stop", PAY_STOP],
  ])("opens %s so that pressing Update changes nothing", (_name, change) => {
    expect(
      planDraftChanges(planDraftOf(change), {
        thisMonth: THIS_MONTH,
        newId: () => change.id,
        words: PLAN_LINE_WORDS,
      }),
    ).toEqual([change]);
  });
});

const names = (starter: Parameters<typeof linesForStarter>[1], lines = facts) =>
  linesForStarter(lines, starter).map(({ name }) => name);

describe("linesForStarter", () => {
  it("offers money in for pay, costs for a rise, and every line to change or stop", () => {
    expect(names("lowerPay")).toEqual(["Pay"]);
    expect(names("incomeStopped")).toEqual(["Pay"]);
    expect(names("costUp")).toEqual(["Rent", "Gym"]);
    expect(names("changeLine")).toEqual(["Pay", "Rent", "Gym", "ISA"]);
    expect(names("stopLine")).toEqual(["Pay", "Rent", "Gym", "ISA"]);
  });

  it("names a line within what a plan can hold", () => {
    const lines = facts.lines.map((line, i) => ({
      ...line,
      name: i === 0 ? "a".repeat(130) : " ",
    }));
    expect(names("changeLine", { ...facts, lines })).toEqual([
      "a".repeat(120),
      "Housing",
      "Expenses",
      "Savings",
    ]);
  });

  it("does not offer money that comes in once as pay", () => {
    const lines = facts.lines.map((line) => ({ ...line, oneOff: line.isIncome }));
    expect(names("lowerPay", { ...facts, lines })).toEqual([]);
    expect(names("incomeStopped", { ...facts, lines })).toEqual(["Pay"]);
  });

  it("leaves out a line that has already ended", () => {
    const ended = planBasisFrom({
      ...PLAN_ROWS,
      budgetEntries: BUDGET_ROWS.map((row) =>
        row.id === GYM ? { ...row, endMonth: "2026-12" } : row,
      ),
    });
    expect(names("costUp", ended.facts)).toEqual(["Rent"]);
  });
});

describe("lineFrequency", () => {
  it("is the line's own, and monthly for a line that is gone", () => {
    const yearly = planBasisFrom({
      ...PLAN_ROWS,
      budgetEntries: BUDGET_ROWS.map((row) =>
        row.id === GYM ? { ...row, frequency: "annual" } : row,
      ),
    });
    expect(lineFrequency(yearly.facts, { entryId: GYM })).toBe("annual");
    expect(lineFrequency(facts, { entryId: PAY })).toBe("monthly");
    expect(lineFrequency(facts, { entryId: "gone" })).toBe("monthly");
  });
});

describe("planMonthOptions", () => {
  it("lists the 24 months a plan shows, and keeps a saved month outside them", () => {
    const months = planMonthOptions(THIS_MONTH, "2027-05");
    expect(months).toHaveLength(24);
    expect(months[0]).toEqual({ value: "2027-01", label: "January 2027" });
    expect(months.at(-1)?.value).toBe("2028-12");
    expect(planMonthOptions(THIS_MONTH, "2026-11")[0]?.value).toBe("2026-11");
    expect(planMonthOptions(THIS_MONTH, "2030-01").at(-1)?.value).toBe("2030-01");
  });
});

describe("samePlanChanges", () => {
  it("reads past the order the server sends fields in, not past a new figure", () => {
    const { id, kind, name, ...rest } = CAR_CHANGE;
    const reversed: PlanChange = { ...rest, name, kind, id };
    expect(samePlanChanges([CAR_CHANGE], [reversed])).toBe(true);
    expect(samePlanChanges([CAR_CHANGE], [{ ...CAR_CHANGE, name: "Van" }])).toBe(false);
    expect(samePlanChanges([CAR_CHANGE, PAY_STOP], [PAY_STOP, CAR_CHANGE])).toBe(false);
  });
});
