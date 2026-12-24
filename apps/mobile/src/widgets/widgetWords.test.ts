import type { HomeStrip } from "@flump/finance-engine/home-strip";
import { getUkTaxYearContext } from "@flump/finance-engine/pay";
import type { SavingsGoalView } from "@flump/finance-engine/savings";
import type { BudgetDataState } from "../features/budget/useBudgetData";
import type { HomeDataState } from "../features/home/useHomeData";
import { nextCheckInText, widgetFigureTexts, widgetGoal } from "./useWidgetFiguresSync";

const OPEN = { budget: true, debt: true };
const BUDGET: BudgetDataState = { status: "notSetUp" };
type Ready = Extract<HomeDataState, { status: "ready" }>;
const HERO: Ready["hero"] = {
  netWorth: -1200,
  change: null,
  trend: null,
  working: { kind: "formula", figureLabel: "Net worth", sentence: "" },
  leftOut: [],
  homeCounted: false,
  currentMonth: "2026-12",
};
const home = (hero: Ready["hero"] = HERO): HomeDataState => ({
  status: "ready",
  hero,
  hasClosed: false,
  rows: { status: "outOfStep", retry: () => undefined },
});
const texts = (over: Partial<HomeStrip>, hero: Ready["hero"] = HERO, open = OPEN) => {
  const strip: HomeStrip = {
    first: { kind: "short", figure: 307, leavesOut: null },
    second: { kind: "owed", figure: 6000 },
    collapsed: false,
    ratesNotice: null,
    ...over,
  };
  return widgetFigureTexts(home(hero), strip, BUDGET, open);
};

describe("the figures a widget says (F4)", () => {
  it("as Home says them: short as a positive figure under its own name", () => {
    expect(texts({})).toEqual({
      netWorth: { label: "Net worth", value: "-£1,200", partial: false },
      leftOver: { label: "Short each month", value: "£307" },
      owed: { label: "What you owe", value: "£6,000" },
      breathingRoom: "none",
    });
  });

  it("a figure that leaves something out, or is refused, is left to the app to explain", () => {
    const partial = { kind: "leftOver", figure: 10, leavesOut: "a student loan plan" } as const;
    const refused = { kind: "refused", notice: "Not for this year" } as const;
    for (const first of [partial, refused]) {
      expect(texts({ first })?.leftOver).toBe("inApp");
    }
  });

  it("a net worth that leaves something out says so; rates that need a notice go to the app", () => {
    const partial = texts({}, { ...HERO, leftOut: ["studentLoan"] });
    expect(partial?.netWorth).toMatchObject({ partial: true });
    const ratesNotice = getUkTaxYearContext(new Date("2026-12-23T12:00:00Z"));
    expect(texts({ ratesNotice })?.leftOver).toBe("inApp");
  });

  it("no accounts, no budget and no debts each say so", () => {
    const empty = { first: { kind: "unset" }, second: { kind: "none" } } as const;
    expect(texts(empty, null)).toEqual({
      netWorth: "none",
      leftOver: "none",
      owed: "none",
      breathingRoom: "none",
    });
    // A card at £0 and a mortgage alone read the same here, so the widget does not say "none".
    expect(texts(empty)?.owed).toBe("inApp");
  });

  it("a closed area's figure is not shown", () => {
    expect(texts({}, HERO, { budget: false, debt: false })).toMatchObject({
      leftOver: "inApp",
      owed: "inApp",
      breathingRoom: "inApp",
    });
  });

  it("nothing while a read is on its way", () => {
    expect(widgetFigureTexts({ status: "loading" }, null, BUDGET, OPEN)).toBeNull();
    expect(widgetFigureTexts(home(), null, { status: "loading" }, OPEN)).toBeNull();
  });
});

const GOAL: SavingsGoalView = {
  id: "g1",
  accountId: "a1",
  accountName: "Easy access",
  label: null,
  target: 3000,
  targetDate: null,
  saved: 4500,
  remaining: 0,
  percent: 100,
  time: { status: "reached" },
  afterToday: null,
  afterAtReach: null,
};

it("a goal never says more is saved than its amount, as on Savings", () => {
  expect(widgetGoal(GOAL)).toMatchObject({ name: "Goal", saved: "£3,000", target: "£3,000" });
  expect(widgetGoal({ ...GOAL, target: null })).toMatchObject({ saved: "£4,500", target: null });
});

it.each([
  ["2026-12", "1 January"],
  ["2026-10", "Ready now"],
])("with %s recorded last, the next check-in is %s", (latestCompletedMonth, expected) => {
  expect(nextCheckInText({ checkInDay: 1, latestCompletedMonth }, "2026-12-23")).toBe(expected);
});
