import { describe, expect, it } from "vite-plus/test";
import type { RawAccount } from "./portfolio.js";
import {
  addGoalMonths,
  canAccountTakeNewGoal,
  goalDateMonth,
  goalDateText,
  goalMonthOf,
  goalProgressText,
  goalSpentAtReachText,
  goalSpentTodayText,
  goalsSpentTodayText,
  goalTimeText,
  goalTitle,
  selectSavingsGoals,
} from "./savings-goals.js";
import type { SavingsGoalRecord, SavingsGoalView } from "./savings-goals.js";

const DEC_2026 = { month: 12, year: 2026 };

const goal = (overrides: Partial<SavingsGoalRecord> = {}): SavingsGoalRecord => ({
  id: "g1",
  accountId: "a1",
  targetAmount: 3000,
  targetDate: null,
  label: "Holiday",
  ...overrides,
});

const holidayPot: RawAccount = {
  id: "a1",
  name: "Holiday pot",
  type: "Saving",
  balance: 2000,
  monthlyContribution: 250,
  interestRate: 0,
};
const rainyDay: RawAccount = {
  id: "a2",
  name: "Rainy day",
  type: "Saving",
  balance: 5000,
  monthlyContribution: null,
  interestRate: 0,
};

describe("canAccountTakeNewGoal", () => {
  it("lets savings and investment accounts take a new goal and no other type", () => {
    expect(canAccountTakeNewGoal("Saving")).toBe(true);
    expect(canAccountTakeNewGoal("Investment")).toBe(true);
    expect(canAccountTakeNewGoal("Current")).toBe(false);
    expect(canAccountTakeNewGoal("Pension")).toBe(false);
    expect(canAccountTakeNewGoal("Credit Card")).toBe(false);
    expect(canAccountTakeNewGoal(undefined)).toBe(false);
  });
});

describe("goalMonthOf", () => {
  it("reads the month on the London clock", () => {
    // 23:30 UTC on 31 March 2027 is 00:30 BST on 1 April in London.
    expect(goalMonthOf(new Date("2027-03-31T23:30:00Z"))).toEqual({ month: 4, year: 2027 });
    // 23:30 UTC on 31 December 2026 is still 31 December in London (GMT).
    expect(goalMonthOf(new Date("2026-12-31T23:30:00Z"))).toEqual({ month: 12, year: 2026 });
  });
});

describe("addGoalMonths", () => {
  it("rolls over the year end", () => {
    expect(addGoalMonths(DEC_2026, 1)).toEqual({ month: 1, year: 2027 });
    expect(addGoalMonths(DEC_2026, 0)).toEqual({ month: 12, year: 2026 });
    expect(addGoalMonths({ month: 1, year: 2027 }, 23)).toEqual({ month: 12, year: 2028 });
  });
});

describe("selectSavingsGoals", () => {
  it("measures a goal on its account and spends it from the savings total", () => {
    const result = selectSavingsGoals({
      accounts: [holidayPot, rainyDay],
      details: [],
      goals: [goal()],
      today: DEC_2026,
    });
    // Savings total: 2,000 + 5,000 = 7,000.
    expect(result.savingsTotal).toBe(7000);
    const [view] = result.goals;
    expect(view).toMatchObject({
      id: "g1",
      accountName: "Holiday pot",
      label: "Holiday",
      target: 3000,
      saved: 2000,
      // 3,000 - 2,000.
      remaining: 1000,
      // floor(2,000 / 3,000 x 100) = floor(66.7) = 66.
      percent: 66,
      // At 0% and £250 a month: 2,250, 2,500, 2,750, 3,000, so month 4, which is April 2027.
      time: { status: "months", months: 4, reachBy: { month: 4, year: 2027 } },
      // 7,000 - 3,000.
      afterToday: 4000,
      // In 4 months: pot 2,000 + 4 x 250 = 3,000; rainy day stays 5,000. 8,000 - 3,000 = 5,000.
      afterAtReach: 5000,
    });
    expect(result.goalsTotal).toBe(3000);
    expect(result.afterAllToday).toBe(4000);
  });

  it("grows the balance at the monthly equivalent of the AER", () => {
    // AER 12.6825030131969% is exactly 1% a month: (1.01)^12 = 1.126825030131969.
    // 1,000 x 1.01^9 = 1,093.69 is short of 1,100; 1,000 x 1.01^10 = 1,104.62 reaches it.
    const result = selectSavingsGoals({
      accounts: [
        {
          id: "a1",
          name: "Growth",
          type: "Investment",
          balance: 1000,
          monthlyContribution: null,
          interestRate: 12.6825030131969,
        },
      ],
      details: [],
      goals: [goal({ targetAmount: 1100 })],
      today: DEC_2026,
    });
    expect(result.goals[0]?.time).toEqual({
      status: "months",
      months: 10,
      reachBy: { month: 10, year: 2027 },
    });
    // At month 10 the total is 1,104.62; less the 1,100 spent leaves 4.62.
    expect(result.goals[0]?.afterAtReach).toBeCloseTo(4.62, 2);
  });

  it("measures a joint account's goal on the whole account and spends only the person's share", () => {
    const result = selectSavingsGoals({
      accounts: [
        {
          id: "a1",
          name: "Joint pot",
          type: "Saving",
          balance: 4000,
          monthlyContribution: 200,
          interestRate: 0,
          ownership: "joint",
          sharePercent: 50,
        },
      ],
      details: [],
      goals: [goal({ targetAmount: 6000 })],
      today: DEC_2026,
    });
    // The person's share of the balance: 4,000 x 50% = 2,000.
    expect(result.savingsTotal).toBe(2000);
    expect(result.goals[0]).toMatchObject({
      saved: 4000,
      remaining: 2000,
      // (6,000 - 4,000) / 200 = 10 months, October 2027.
      time: { status: "months", months: 10, reachBy: { month: 10, year: 2027 } },
      // 2,000 - (6,000 x 50% = 3,000) = -1,000.
      afterToday: -1000,
      // Share in 10 months: 2,000 + 10 x (200 x 50% = 100) = 3,000; less 3,000 is 0.
      afterAtReach: 0,
    });
    expect(result.goalsTotal).toBe(3000);
  });

  it("says a goal is reached once the balance holds the amount, and at the amount exactly", () => {
    const above = selectSavingsGoals({
      accounts: [holidayPot],
      details: [],
      goals: [goal({ targetAmount: 1999 }), goal({ id: "g2", targetAmount: 2000 })],
      today: DEC_2026,
    });
    expect(above.goals.map((g) => g.time)).toEqual([{ status: "reached" }, { status: "reached" }]);
    expect(above.goals.map((g) => g.percent)).toEqual([100, 100]);
    expect(above.goals.map((g) => g.remaining)).toEqual([0, 0]);
    expect(above.goals.map((g) => g.afterAtReach)).toEqual([null, null]);
    // Reached at the amount exactly even with nothing going in.
    const still = selectSavingsGoals({
      accounts: [{ ...rainyDay, id: "a1" }],
      details: [],
      goals: [goal({ targetAmount: 5000 })],
      today: DEC_2026,
    });
    expect(still.goals[0]?.time).toEqual({ status: "reached" });
    // One pound more is not reached: 2,001 - 2,000 = 1 left, one month at £250.
    const below = selectSavingsGoals({
      accounts: [holidayPot],
      details: [],
      goals: [goal({ targetAmount: 2001 })],
      today: DEC_2026,
    });
    expect(below.goals[0]?.time).toMatchObject({ status: "months", months: 1 });
  });

  it("gives no estimate when nothing goes in and nothing grows", () => {
    const result = selectSavingsGoals({
      accounts: [
        { id: "a1", name: "Still", type: "Saving", balance: 500, monthlyContribution: null },
        { id: "a2", name: "Empty", type: "Saving", balance: 0, interestRate: 5 },
        { id: "a3", name: "Rate only", type: "Saving", balance: 500, interestRate: 5 },
      ],
      details: [],
      goals: [
        goal({ accountId: "a1" }),
        goal({ id: "g2", accountId: "a2" }),
        goal({ id: "g3", accountId: "a3", targetAmount: 525 }),
      ],
      today: DEC_2026,
    });
    expect(result.goals[0]?.time).toEqual({ status: "no-saving" });
    expect(result.goals[0]?.afterAtReach).toBeNull();
    expect(result.goals[1]?.time).toEqual({ status: "no-saving" });
    // 500 at 5% AER reaches 525 after exactly 12 months (500 x 1.05 = 525).
    expect(result.goals[2]?.time).toMatchObject({ status: "months", months: 12 });
  });

  it("says when a goal is not reached within 50 years", () => {
    // £1 a month at 0% reaches 600 in 600 months; 601 is past the 600-month search.
    const result = selectSavingsGoals({
      accounts: [{ id: "a1", name: "Slow", type: "Saving", balance: 0, monthlyContribution: 1 }],
      details: [],
      goals: [goal({ targetAmount: 601 }), goal({ id: "g2", targetAmount: 600 })],
      today: DEC_2026,
    });
    expect(result.goals[0]?.time).toEqual({ status: "not-reached" });
    expect(result.goals[1]?.time).toMatchObject({ status: "months", months: 600 });
  });

  it("keeps a goal with no amount, without progress, time or spending", () => {
    const result = selectSavingsGoals({
      accounts: [holidayPot],
      details: [],
      goals: [goal({ targetAmount: null, targetDate: "2027-06-01" })],
      today: DEC_2026,
    });
    expect(result.goals[0]).toMatchObject({
      target: null,
      remaining: null,
      percent: null,
      time: { status: "no-amount" },
      afterToday: null,
      afterAtReach: null,
      targetDate: "2027-06-01",
    });
    expect(result.goalsTotal).toBe(0);
    expect(result.afterAllToday).toBeNull();
  });

  it("adds up several goals on one account and leaves out goals on other account types", () => {
    const result = selectSavingsGoals({
      accounts: [holidayPot, rainyDay, { id: "c1", name: "Bank", type: "Current", balance: 900 }],
      details: [],
      goals: [
        goal(),
        goal({ id: "g2", label: "Bike", targetAmount: 1000 }),
        goal({ id: "g3", accountId: "c1", targetAmount: 50 }),
        goal({ id: "g4", accountId: "gone", targetAmount: 50 }),
      ],
      today: DEC_2026,
    });
    expect(result.goals.map((g) => g.id)).toEqual(["g1", "g2"]);
    // 3,000 + 1,000 = 4,000; 7,000 - 4,000 = 3,000.
    expect(result.goalsTotal).toBe(4000);
    expect(result.afterAllToday).toBe(3000);
    // The bike goal is measured on the whole pot on its own: 2,000 of 1,000 is reached.
    expect(result.goals[1]?.time).toEqual({ status: "reached" });
  });
});

const pounds = (value: number) => `£${value.toLocaleString("en-GB")}`;
const view = (overrides: Partial<SavingsGoalView> = {}): SavingsGoalView => ({
  id: "g1",
  accountId: "a1",
  accountName: "Holiday pot",
  label: "Holiday",
  target: 3000,
  targetDate: null,
  saved: 2000,
  remaining: 1000,
  percent: 66,
  time: { status: "months", months: 4, reachBy: { month: 4, year: 2027 } },
  afterToday: 4000,
  afterAtReach: 5000,
  ...overrides,
});

describe("goal words", () => {
  it("names the goal by what it is for", () => {
    expect(goalTitle(view())).toBe("Holiday");
    expect(goalTitle(view({ label: null }))).toBe("Goal");
  });

  it("says how much is saved, never more than the amount", () => {
    expect(goalProgressText(view(), pounds)).toBe("£2,000 of £3,000 saved.");
    expect(goalProgressText(view({ saved: 4500 }), pounds)).toBe("£3,000 of £3,000 saved.");
    expect(goalProgressText(view({ target: null }), pounds)).toBeNull();
  });

  it("words each kind of estimate", () => {
    expect(goalTimeText(view())).toBe("Estimated time to reach it: 4 months, around April 2027.");
    expect(
      goalTimeText(
        view({ time: { status: "months", months: 30, reachBy: { month: 6, year: 2029 } } }),
      ),
    ).toBe("Estimated time to reach it: 2 years 6 months, around June 2029.");
    expect(goalTimeText(view({ time: { status: "reached" } }))).toBe(
      "The account already holds this amount.",
    );
    expect(goalTimeText(view({ time: { status: "no-saving" } }))).toBe(
      "No estimate yet. The account has no monthly saving or interest rate set.",
    );
    expect(goalTimeText(view({ time: { status: "not-reached" } }))).toBe(
      "This estimate does not reach it within 50 years.",
    );
    expect(goalTimeText(view({ time: { status: "no-amount" } }))).toBe(
      "Set an amount to see how long it could take.",
    );
  });

  it("reads the date the person set as a month, and nothing for a bad date", () => {
    expect(goalDateText(view({ targetDate: "2027-06-01" }))).toBe("You set this for June 2027.");
    expect(goalDateText(view({ targetDate: null }))).toBeNull();
    expect(goalDateMonth("2027-13-01")).toBeNull();
    expect(goalDateMonth("June")).toBeNull();
    expect(goalDateMonth("2027-01-31")).toEqual({ month: 1, year: 2027 });
  });

  it("says what spending the goal leaves, today and when it is reached", () => {
    expect(goalSpentTodayText(view(), pounds)).toBe(
      "Spent today, it would leave your savings at £4,000.",
    );
    expect(goalSpentTodayText(view({ afterToday: 0 }), pounds)).toBe(
      "Spent today, it would leave your savings at £0.",
    );
    expect(goalSpentTodayText(view({ afterToday: -999.6 }), pounds)).toBe(
      "This goal is £1,000 more than your savings today.",
    );
    expect(goalSpentTodayText(view({ afterToday: null }), pounds)).toBeNull();
    // Between -0.5 and 0 rounds to -0, which must read as £0, not "-£0".
    const signed = (value: number) => (Object.is(value, -0) ? "-£0" : pounds(value));
    expect(goalSpentTodayText(view({ afterToday: -0.4 }), signed)).toBe(
      "Spent today, it would leave your savings at £0.",
    );
    expect(goalSpentAtReachText(view({ afterAtReach: -0.4 }), signed)).toBe(
      "Spent in April 2027, your savings could be £0.",
    );
    expect(goalSpentAtReachText(view(), pounds)).toBe(
      "Spent in April 2027, your savings could be £5,000.",
    );
    expect(goalSpentAtReachText(view({ afterAtReach: -250 }), pounds)).toBe(
      "In April 2027, this goal could be £250 more than your savings.",
    );
    expect(
      goalSpentAtReachText(view({ afterAtReach: null, time: { status: "reached" } }), pounds),
    ).toBeNull();
  });

  it("says what spending every goal leaves", () => {
    const totals = { goals: [], savingsTotal: 7000, goalsTotal: 4000 };
    expect(goalsSpentTodayText({ ...totals, afterAllToday: 3000 }, pounds)).toBe(
      "With every goal spent today, your savings would be £3,000.",
    );
    expect(goalsSpentTodayText({ ...totals, afterAllToday: -500 }, pounds)).toBe(
      "Your goals add up to £500 more than your savings today.",
    );
    expect(goalsSpentTodayText({ ...totals, afterAllToday: null }, pounds)).toBeNull();
    const signed = (value: number) => (Object.is(value, -0) ? "-£0" : pounds(value));
    expect(goalsSpentTodayText({ ...totals, afterAllToday: -0.2 }, signed)).toBe(
      "With every goal spent today, your savings would be £0.",
    );
  });
});
