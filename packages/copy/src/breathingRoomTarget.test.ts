import { selectBreathingRoomTarget } from "@flump/finance-engine/budget";
import { describe, expect, it } from "vite-plus/test";
import {
  BREATHING_ROOM_TARGET,
  targetLines,
  targetProgress,
  targetSummary,
} from "./breathingRoomTarget.js";

const basis = {
  liquidCash: 8200,
  monthlyFromSavings: 1615,
  keptIncome: 0,
  coveredByIncome: false,
};

describe("the Breathing room target's words", () => {
  it("states the amount, what it is made of and the difference", () => {
    // 6 x £1,615 = £9,690, £1,490 over £8,200.
    const target = selectBreathingRoomTarget(6, basis);
    expect(target.status === "amount" ? targetProgress(target) : null).toBe("£8,200 of £9,690");
    expect(targetLines(6, target)).toEqual([
      "6 months at £1,615 a month of essentials.",
      "That is £1,490 more than the money you have to draw on now.",
    ]);
  });

  it("says it is covered plainly, with no praise", () => {
    expect(targetLines(3, selectBreathingRoomTarget(3, basis))).toEqual([
      "3 months at £1,615 a month of essentials.",
      "The money you have to draw on covers this.",
    ]);
  });

  it("names the income kept, shows pence where there are some, and needs no amount without a draw", () => {
    // £1,615 less £999.50 kept is £615.50 a month. 18 x £615.50 = £11,079, £2,879 over £8,200.
    const kept = { ...basis, monthlyFromSavings: 615.5, keptIncome: 999.5 };
    expect(targetLines(18, selectBreathingRoomTarget(18, kept))).toEqual([
      "1 year 6 months at £615.50 a month of essentials, after the income you keep.",
      "That is £2,879 more than the money you have to draw on now.",
    ]);
    expect(targetLines(6, { status: "covered-by-income" })).toEqual([
      BREATHING_ROOM_TARGET.coveredByIncome,
    ]);
  });

  it("adds the target to the closed summary", () => {
    expect(targetSummary(6)).toBe("Your target: 6 months.");
  });

  it("names the limits the field takes, and suggests no number", () => {
    expect(BREATHING_ROOM_TARGET.invalid).toBe("Enter a whole number from 1 to 120.");
    expect(BREATHING_ROOM_TARGET.intro).not.toMatch(/\d/);
  });
});
