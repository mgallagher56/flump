// @vitest-environment node
import { breathingRoomValue, buildFinancialPicture, monthsOfCoverFor } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { EXAMPLE_TOTALS, pictureInputFor, whereYouStand } from "./whereYouStand";

describe("whereYouStand: the app's figures from five ballpark figures", () => {
  it("works the example out as the app would: £14,000, £500 left over, about 3 months", () => {
    // 6,000 + 20,000 - 12,000 = 14,000; 2,400 - 1,900 = 500; 6,000 / 1,900 = 3.16, stored 3.2, shown to the nearest half month as 3.
    const result = whereYouStand(EXAMPLE_TOTALS);
    expect(result).toEqual({
      netWorth: 14_000,
      leftOver: 500,
      incomeOnly: null,
      breathingRoomMonths: 3.2,
    });
    expect(breathingRoomValue(result.breathingRoomMonths)).toBe("About 3 months");
  });

  it("reads net worth and left over from the engine's own financial picture", () => {
    const totals = { cash: 1500, otherAssets: 0, owed: 4000, comesIn: 1800, goesOut: 2000 };
    const picture = buildFinancialPicture(pictureInputFor(totals));
    const result = whereYouStand(totals);
    expect(result.netWorth).toBe(picture.netWorth.netWorth);
    expect(picture.budget.status === "known" && picture.budget.value.surplus).toBe(-200);
    // A short month and a negative net worth are figures like any other, signed.
    expect(result).toMatchObject({ netWorth: -2500, leftOver: -200 });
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
    const empty = { cash: null, otherAssets: null, owed: null, comesIn: null, goesOut: null };
    expect(whereYouStand(empty)).toEqual({
      netWorth: 0,
      leftOver: null,
      incomeOnly: null,
      breathingRoomMonths: null,
    });
    // Nothing coming in: no left over, as the app's Home strip.
    expect(whereYouStand({ ...EXAMPLE_TOTALS, comesIn: null }).leftOver).toBeNull();
    // Income and nothing going out: the income alone, never income less nothing as left over.
    expect(whereYouStand({ ...EXAMPLE_TOTALS, goesOut: null })).toMatchObject({
      leftOver: null,
      incomeOnly: 2400,
    });
    expect(whereYouStand({ ...EXAMPLE_TOTALS, goesOut: 0 }).incomeOnly).toBe(2400);
    // Nothing going out: breathing room has no divisor, so it is not set (never infinite).
    expect(whereYouStand({ ...EXAMPLE_TOTALS, goesOut: 0 }).breathingRoomMonths).toBeNull();
  });

  it("works out no tax: no salary or region reaches the engine", () => {
    const input = pictureInputFor(EXAMPLE_TOTALS);
    expect(input.profile.annualSalary).toBeNull();
    expect(buildFinancialPicture(input).takeHome.status).toBe("unknown");
  });
});
