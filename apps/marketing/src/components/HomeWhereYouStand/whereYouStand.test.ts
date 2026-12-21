// @vitest-environment node
import { breathingRoomValue, buildFinancialPicture, monthsOfCoverFor } from "@flump/finance-engine";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { EXAMPLE_TOTALS, pictureInputFor, whereYouStand } from "./whereYouStand";

// Take-home pay is for the tax year by the clock: pin it inside 2026/27.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-15T12:00:00Z"));
});
afterAll(() => {
  vi.useRealTimers();
});

const EMPTY = { salary: null, goesOut: null, cash: null, home: null, owed: null };

describe("whereYouStand: the app's figures from five ballpark figures", () => {
  it("works the example out as the app would: £22,000, £493 left over, about 3 months", () => {
    // Net worth: 6,000 savings + 20,000 home equity - 4,000 loans and cards = 22,000.
    // Take-home on 35,000, 2026/27 outside Scotland, no pension or student loan: Income Tax
    // (35,000 - 12,570) x 20% = 4,486; National Insurance (35,000 - 12,570) x 8% = 1,794.40;
    // 35,000 - 4,486 - 1,794.40 = 28,719.60 a year, 2,393.30 a month, 2,393 to the pound.
    // Left over: 2,393 - 1,900 = 493. Breathing room: 6,000 / 1,900 = 3.16, stored 3.2, shown as 3.
    const result = whereYouStand(EXAMPLE_TOTALS);
    expect(result).toEqual({
      netWorth: 22_000,
      takeHome: 2393,
      taxYear: "2026/27",
      leftOver: 493,
      incomeOnly: null,
      breathingRoomMonths: 3.2,
    });
    expect(breathingRoomValue(result.breathingRoomMonths)).toBe("About 3 months");
  });

  it("works take-home pay out from the salary as the app does, with no pension or student loan", () => {
    const input = pictureInputFor(EXAMPLE_TOTALS);
    expect(input.profile).toMatchObject({
      annualSalary: 35_000,
      employmentType: "employed",
      taxRegion: "ENGLAND",
      pensionPercent: 0,
      studentLoanPlans: [],
    });
    const picture = buildFinancialPicture(input);
    expect(picture.takeHome.status === "known" && picture.takeHome.value.monthly).toBe(2393);
  });

  it("counts the home's equity and loans and cards, so the mortgage is never owed twice", () => {
    const result = whereYouStand({ ...EXAMPLE_TOTALS, home: 45_000, owed: 0 });
    // 6,000 + 45,000 - 0 = 51,000.
    expect(result.netWorth).toBe(51_000);
    // A short month and a negative net worth are figures like any other, signed.
    expect(whereYouStand({ ...EXAMPLE_TOTALS, home: 0, owed: 9000, goesOut: 2593 })).toMatchObject({
      netWorth: -3000,
      leftOver: -200,
    });
  });

  it("uses the engine's one breathing room ratio over everything that goes out", () => {
    const totals = { ...EXAMPLE_TOTALS, cash: 10_000, goesOut: 1234 };
    // 10,000 / 1,234 = 8.10, so 8.1: the same as the engine's ratio.
    expect(whereYouStand(totals).breathingRoomMonths).toBe(8.1);
    expect(monthsOfCoverFor(10_000, 1234)).toBe(8.1);
    // No estimated loan minimum on top: the visitor's "goes out" already holds repayments.
    expect(whereYouStand({ ...EXAMPLE_TOTALS, owed: 50_000 }).breathingRoomMonths).toBe(3.2);
  });

  it("leaves a figure not set when its fields are empty, never a made-up zero", () => {
    expect(whereYouStand(EMPTY)).toEqual({
      netWorth: 0,
      takeHome: null,
      taxYear: null,
      leftOver: null,
      incomeOnly: null,
      breathingRoomMonths: null,
    });
    // No salary: no take-home pay, so no left over, as the app's Home strip.
    expect(whereYouStand({ ...EXAMPLE_TOTALS, salary: null })).toMatchObject({
      takeHome: null,
      leftOver: null,
      incomeOnly: null,
    });
    // Income and nothing going out: the take-home alone, never income less nothing as left over.
    expect(whereYouStand({ ...EXAMPLE_TOTALS, goesOut: null })).toMatchObject({
      leftOver: null,
      incomeOnly: 2393,
    });
    expect(whereYouStand({ ...EXAMPLE_TOTALS, goesOut: 0 }).incomeOnly).toBe(2393);
    // Nothing going out: breathing room has no divisor, so it is not set (never infinite).
    expect(whereYouStand({ ...EXAMPLE_TOTALS, goesOut: 0 }).breathingRoomMonths).toBeNull();
  });
});
