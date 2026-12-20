// @vitest-environment node
import type { HouseholdViewNetWorthMonth } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { buildHouseholdHistory } from "./householdHistory";

const month = (m: string, netWorth: number, allCarried = false): HouseholdViewNetWorthMonth => ({
  month: m,
  netWorth,
  totalAssets: Math.max(netWorth, 0),
  totalLiabilities: Math.max(-netWorth, 0),
  allCarried,
});

describe("buildHouseholdHistory", () => {
  it("returns an empty series when the view has no monthly net worth", () => {
    expect(buildHouseholdHistory([])).toEqual({ points: [], recordedMonths: 0 });
  });

  it("charts the view's household net worth as sent, never re-adding account balances", () => {
    // The backend worked these out with the engine (a credit card saved as +1,000 counted as
    // 1,000 owed, a student loan left out), so the chart shows exactly 3,000 and 5,500. Adding
    // raw balances instead would give 4,000 + 1,000 + 30,000 = 35,000 for September.
    const result = buildHouseholdHistory([month("2026-09", 3000), month("2026-10", 5500)]);
    expect(result).toEqual({
      points: [
        { month: "2026-09", label: "Sep 26", netWorth: 3000, recorded: 3000, carried: null },
        { month: "2026-10", label: "Oct 26", netWorth: 5500, recorded: 5500, carried: null },
      ],
      recordedMonths: 2,
    });
  });

  it("puts an all-carried month on the carried line only", () => {
    const result = buildHouseholdHistory([month("2026-11", -250.5, true)]);
    expect(result).toEqual({
      points: [
        { month: "2026-11", label: "Nov 26", netWorth: -250.5, recorded: null, carried: -250.5 },
      ],
      recordedMonths: 0,
    });
  });
});
