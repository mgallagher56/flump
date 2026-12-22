import { describe, expect, it } from "vite-plus/test";
import {
  breathingRoomTargetLabel,
  isBreathingRoomTarget,
  MAX_BREATHING_ROOM_TARGET_MONTHS,
  savedBreathingRoomTarget,
  selectBreathingRoomTarget,
} from "./breathing-room-target.js";
import type { BreathingRoomTargetBasis } from "./breathing-room-target.js";

const basis = (over: Partial<BreathingRoomTargetBasis> = {}): BreathingRoomTargetBasis => ({
  liquidCash: 8200,
  monthlyFromSavings: 1615,
  keptIncome: 0,
  coveredByIncome: false,
  ...over,
});

describe("selectBreathingRoomTarget", () => {
  it("is the months at what is drawn each month, beside the money to draw on", () => {
    // 6 x £1,615 = £9,690. £9,690 - £8,200 = £1,490. 8,200 / 9,690 = 84.6%, rounded down to 84.
    expect(selectBreathingRoomTarget(6, basis())).toEqual({
      status: "amount",
      amount: 9690,
      held: 8200,
      difference: 1490,
      covered: false,
      percent: 84,
      monthly: 1615,
      incomeKept: false,
    });
  });

  it("is covered from the exact amount up, and not a pound below", () => {
    // 5 x £1,615 = £8,075.
    expect(selectBreathingRoomTarget(5, basis({ liquidCash: 8075 }))).toMatchObject({
      covered: true,
      difference: 0,
      percent: 100,
    });
    // 8,074 / 8,075 = 99.99%: never 100 while a pound is missing.
    expect(selectBreathingRoomTarget(5, basis({ liquidCash: 8074 }))).toMatchObject({
      covered: false,
      difference: 1,
      percent: 99,
    });
    expect(selectBreathingRoomTarget(5, basis({ liquidCash: 20_000 }))).toMatchObject({
      held: 20_000,
      covered: true,
      difference: 0,
      percent: 100,
    });
  });

  it("compares the whole pounds shown, so the difference is one amount less the other", () => {
    // 3 x £100.45 = £301.35, shown £301. £200.60 is shown £201. £301 - £201 = £100.
    expect(
      selectBreathingRoomTarget(3, basis({ liquidCash: 200.6, monthlyFromSavings: 100.45 })),
    ).toMatchObject({ amount: 301, held: 201, difference: 100, percent: 66 });
  });

  it("counts what is drawn after the income kept, and says so", () => {
    // £1,615 less £1,000 kept is £615 a month: 6 x £615 = £3,690.
    expect(
      selectBreathingRoomTarget(6, basis({ monthlyFromSavings: 615, keptIncome: 1000 })),
    ).toMatchObject({ amount: 3690, monthly: 615, incomeKept: true, covered: true });
  });

  it("comes to no amount when the income kept covers everything", () => {
    expect(
      selectBreathingRoomTarget(
        6,
        basis({ monthlyFromSavings: 0, keptIncome: 2000, coveredByIncome: true }),
      ),
    ).toEqual({ status: "covered-by-income" });
  });

  it("starts at nothing, and an overdrawn total counts as nothing", () => {
    for (const liquidCash of [0, -50]) {
      expect(selectBreathingRoomTarget(1, basis({ liquidCash }))).toMatchObject({
        held: 0,
        difference: 1615,
        percent: 0,
        covered: false,
      });
    }
  });
});

describe("isBreathingRoomTarget", () => {
  it("takes whole months from 1 to 120 only", () => {
    expect(MAX_BREATHING_ROOM_TARGET_MONTHS).toBe(120);
    expect([1, 6, 120].map(isBreathingRoomTarget)).toEqual([true, true, true]);
    expect([0, -1, 121, 1.5, Number.NaN, "6", null, undefined].map(isBreathingRoomTarget)).toEqual(
      Array.from({ length: 8 }, () => false),
    );
  });
});

it("reads the saved target from a profile, and anything else as none", () => {
  expect(savedBreathingRoomTarget({ breathingRoomTargetMonths: 6 })).toBe(6);
  for (const profile of [
    { breathingRoomTargetMonths: null },
    { breathingRoomTargetMonths: 0 },
    {},
    null,
    undefined,
    "6",
  ]) {
    expect(savedBreathingRoomTarget(profile)).toBeNull();
  }
});

it("words the target as Breathing room words months", () => {
  expect([1, 6, 12, 18, 120].map(breathingRoomTargetLabel)).toEqual([
    "1 month",
    "6 months",
    "1 year",
    "1 year 6 months",
    "10 years",
  ]);
});
