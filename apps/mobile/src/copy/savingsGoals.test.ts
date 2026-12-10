import { legacyGoalLine, legacyProgressLine, legacyReachedLine } from "./savingsGoals";

describe("old goal lines (web's AccountGoalSection words)", () => {
  const goal = { targetAmount: 2000, targetDate: "2027-06-01", label: "Holiday" };

  it("names the amount, owed or held, and the month", () => {
    expect(legacyGoalLine(goal, false)).toBe("Goal: £2,000 in this account by June 2027.");
    expect(legacyGoalLine(goal, true)).toBe("Goal: £2,000 owed by June 2027.");
    expect(legacyGoalLine({ ...goal, targetAmount: null }, false)).toBe("Goal: by June 2027.");
    expect(legacyGoalLine({ targetAmount: null, targetDate: null, label: "Car" }, false)).toBe(
      "Goal: Car.",
    );
    expect(legacyGoalLine({ targetAmount: null, targetDate: null, label: null }, false)).toBe(
      "Goal set.",
    );
  });

  it("is reached at the amount exactly: a debt at or under, anything else at or over", () => {
    expect(legacyReachedLine(goal, 2000, false)).toBe(
      "Balance £2,000. You set this goal for June 2027.",
    );
    expect(legacyReachedLine(goal, 1999, false)).toBeNull();
    expect(legacyReachedLine(goal, 2000, true)).toBe(
      "Balance £2,000. You set this goal for June 2027.",
    );
    expect(legacyReachedLine(goal, 2001, true)).toBeNull();
    expect(legacyReachedLine({ ...goal, targetDate: null }, 2500, false)).toBe(
      "Balance £2,500. You set this goal.",
    );
  });

  it("says how the balance moved since the first month, a debt going down as paid off", () => {
    // 900 - 1,200 = -300: owed down £300.
    expect(legacyProgressLine(900, { value: 1200, month: 3 }, true)).toBe(
      "£300 paid off since March.",
    );
    // 1,204 - 1,100 = +104.
    expect(legacyProgressLine(1204, { value: 1100, month: 9 }, false)).toBe(
      "Balance changed by +£104 since September.",
    );
    // 1,000 - 1,100 = -100, U+2212 as web's.
    expect(legacyProgressLine(1000, { value: 1100, month: 9 }, false)).toBe(
      "Balance changed by −£100 since September.",
    );
    expect(legacyProgressLine(1100, { value: 1100, month: 9 }, false)).toBeNull();
    expect(legacyProgressLine(1100, null, false)).toBeNull();
  });
});
