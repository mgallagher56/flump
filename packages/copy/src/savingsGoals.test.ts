import { describe, expect, it } from "vite-plus/test";
import {
  changeGoalLabel,
  GOAL_FORM,
  GOALS,
  legacyGoalLine,
  legacyProgressLine,
  legacyReachedLine,
  removeGoalLabel,
} from "./savingsGoals.js";

const goal = { targetAmount: 2000, targetDate: "2027-06-01", label: null };

describe("savings goals words", () => {
  it("pins the words both apps show", () => {
    expect([
      GOALS.title,
      GOALS.description,
      GOALS.emptyDescription,
      GOALS.add,
      GOALS.change,
      GOALS.remove,
      GOALS.saved,
      GOALS.changed,
      GOALS.removed,
      GOALS.accountGoalsLabel,
      GOALS.changeGoal,
      GOALS.removeGoal,
      changeGoalLabel("Holiday"),
      removeGoalLabel("Holiday"),
    ]).toEqual([
      "Your goals",
      "Estimates from each account's balance, monthly saving and interest rate.",
      "Add a goal to see how long it could take.",
      "Add a goal",
      "Change",
      "Remove",
      "Goal saved.",
      "Goal changed.",
      "Goal removed.",
      "Account goals",
      "Change goal",
      "Remove goal",
      "Change Holiday",
      "Remove Holiday",
    ]);
    expect([
      GOAL_FORM.label,
      GOAL_FORM.amount,
      GOAL_FORM.date,
      GOAL_FORM.account,
      GOAL_FORM.chooseAccount,
      GOAL_FORM.save,
      GOAL_FORM.saveChanges,
      GOAL_FORM.cancel,
      GOAL_FORM.needLabelOrAmount,
      GOAL_FORM.amountNegative,
      GOAL_FORM.needAccount,
    ]).toEqual([
      "What are you saving for?",
      "Amount",
      "By when (optional)",
      "Saving in",
      "Choose an account",
      "Save goal",
      "Save changes",
      "Cancel",
      "Enter what you are saving for or an amount.",
      "Enter an amount of £0 or more.",
      "Choose the account you are saving in.",
    ]);
  });

  it("sums up an old goal", () => {
    expect(legacyGoalLine(goal, true)).toBe("Goal: £2,000 owed by June 2027.");
    expect(legacyGoalLine(goal, false)).toBe("Goal: £2,000 in this account by June 2027.");
    expect(legacyGoalLine({ ...goal, targetDate: null }, false)).toBe(
      "Goal: £2,000 in this account.",
    );
    expect(legacyGoalLine({ ...goal, targetAmount: null }, false)).toBe("Goal: by June 2027.");
    const bare = { targetAmount: null, targetDate: null };
    expect(legacyGoalLine({ ...bare, label: "A car" }, false)).toBe("Goal: A car.");
    expect(legacyGoalLine({ ...bare, label: null }, false)).toBe("Goal set.");
  });

  it("says an old goal's amount is met", () => {
    expect(legacyReachedLine(goal, 1204, true)).toBe(
      "Balance £1,204. You set this goal for June 2027.",
    );
    expect(legacyReachedLine({ ...goal, targetDate: null }, 2500, false)).toBe(
      "Balance £2,500. You set this goal.",
    );
    expect(legacyReachedLine(goal, 2500, true)).toBeNull();
    expect(legacyReachedLine(goal, 2000, false)).toBe(
      "Balance £2,000. You set this goal for June 2027.",
    );
    expect(legacyReachedLine(goal, 2000, true)).toBe(
      "Balance £2,000. You set this goal for June 2027.",
    );
    expect(legacyReachedLine(goal, 1999, false)).toBeNull();
    expect(legacyReachedLine(goal, 2001, true)).toBeNull();
    expect(legacyReachedLine(goal, 1204, false)).toBeNull();
    expect(legacyReachedLine({ ...goal, targetAmount: null }, 2500, false)).toBeNull();
  });

  it("writes a balance below zero with its sign", () => {
    expect(legacyReachedLine(goal, -50, true)).toBe(
      "Balance -£50. You set this goal for June 2027.",
    );
  });

  it("says how the balance moved", () => {
    const earliest = { value: 1000, month: 3 };
    expect(legacyProgressLine(700, earliest, true)).toBe("£300 paid off since March.");
    expect(legacyProgressLine(1300, earliest, true)).toBe(
      "Balance changed by +\u2060£300 since March.",
    );
    expect(legacyProgressLine(700, earliest, false)).toBe(
      "Balance changed by \u2212\u2060£300 since March.",
    );
    expect(legacyProgressLine(1104, { value: 1000, month: 9 }, false)).toBe(
      "Balance changed by +\u2060£104 since September.",
    );
    expect(legacyProgressLine(1000, earliest, false)).toBeNull();
    expect(legacyProgressLine(1000, null, false)).toBeNull();
  });
});
