import { describe, expect, it } from "vite-plus/test";
import {
  barAmounts,
  monthBarLabel,
  monthBarName,
  monthBarsSummary,
  taxYearBarName,
  taxYearBarNote,
  taxYearBarsSummary,
} from "./barHistory.js";

const bar = (id: string, value: number | null, isCurrent = false) => ({ id, value, isCurrent });
const money = (amount: number) => `£${amount.toFixed(2)}`;

describe("the amounts on the bars", () => {
  it("are whole where the longest fits, then short, then left off", () => {
    // "£12,400" is 7 characters: 7 * 8 + 4 = 60. "£12.4k" is 6: 52.
    const { fitted } = barAmounts();
    expect(fitted([0, 12_400], 60)).toEqual(["£0", "£12,400"]);
    expect(fitted([0, 12_400], 59)).toEqual(["£0", "£12.4k"]);
    expect(fitted([0, 12_400], 51)).toBeNull();
  });

  it("are at least as wide as the year under them, and a million has its own short form", () => {
    // "£1,312,400" is 10 characters: 84. "2026" needs 36, even where the amount is "£5".
    const { fitted, wholeFits } = barAmounts();
    expect(fitted([1_312_400], 83)).toEqual(["£1.3m"]);
    expect([fitted([5], 36), fitted([5], 35)]).toEqual([["£5"], null]);
    // "£312,400" is 8 characters: 68.
    expect([wholeFits([900, 312_400], 68), wholeFits([900, 312_400], 67)]).toEqual([true, false]);
  });

  it("leave room for a longer name, and write nothing for an amount not known", () => {
    // "2026/27" is 7 characters: 60.
    const { fitted, wholeFits } = barAmounts({ name: 7 });
    expect(fitted([null, 5], 60)).toEqual(["", "£5"]);
    expect(fitted([null, 5], 59)).toBeNull();
    expect([wholeFits([5], 60), wholeFits([5], 59)]).toEqual([true, false]);
  });

  it("are in the currency asked for", () => {
    const { whole, exact } = barAmounts({ currency: "EUR", fractionDigits: 2 });
    expect([whole(1200.5), exact(1200.5)]).toEqual(["€1,201", "€1,200.50"]);
    expect(barAmounts().exact(1200.5)).toBe("£1,201");
  });
});

describe("months", () => {
  it("name the bar, and the month that is not over", () => {
    expect(monthBarLabel(bar("2026-09", 1))).toBe("Sep");
    expect(monthBarName(bar("2026-09", 1))).toBe("September 2026");
    expect(monthBarName(bar("2026-12", 1, true))).toBe("December 2026 so far");
  });

  it("sum up the run, with its largest month only when one stands alone", () => {
    // 0.10 + 0.20 + 1,200 = 1,200.30.
    expect(
      monthBarsSummary([bar("2026-10", 0.1), bar("2026-11", 1200), bar("2026-12", 0.2)], money),
    ).toBe(
      "£1200.30 paid from October 2026 to December 2026. The largest month was November 2026, at £1200.00.",
    );
    expect(monthBarsSummary([bar("2026-10", 5), bar("2026-11", 0), bar("2026-12", 5)], money)).toBe(
      "£10.00 paid from October 2026 to December 2026.",
    );
    expect(monthBarsSummary([], money)).toBe("");
  });
});

describe("tax years", () => {
  it("say which year is not over and which has no figure", () => {
    expect(taxYearBarNote(bar("2025/26", 1))).toBe("");
    expect(taxYearBarNote(bar("2025/26", null))).toBe("no figure");
    expect(taxYearBarNote(bar("2026/27", 1, true))).toBe("not over");
    expect(taxYearBarName(bar("2026/27", 1, true))).toBe("2026/27, not over");
    expect(taxYearBarName(bar("2025/26", 1))).toBe("2025/26");
  });

  it("say what the bars show", () => {
    expect(taxYearBarsSummary([bar("2023/24", 1), bar("2024/25", 2), bar("2025/26", 3)])).toBe(
      "Your income outside PAYE before expenses, 2023/24 to 2025/26.",
    );
    expect(
      taxYearBarsSummary([bar("2024/25", 1), bar("2025/26", null), bar("2026/27", 3, true)]),
    ).toBe(
      "Your income outside PAYE before expenses, 2024/25 to 2026/27. A year with no estimate has no bar. 2026/27 is not over, so its figure can change.",
    );
    expect(taxYearBarsSummary([])).toBe("");
  });
});
