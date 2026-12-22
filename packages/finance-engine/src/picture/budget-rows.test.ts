// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { budgetEntryFromRow } from "./budget-rows.js";

describe("budgetEntryFromRow", () => {
  it("a missing or unreadable share is null; a stored one is read as a number", () => {
    expect(budgetEntryFromRow({ amount: 100 }).sharePercent).toBeNull();
    expect(budgetEntryFromRow({ amount: 100, sharePercent: "abc" }).sharePercent).toBeNull();
    expect(budgetEntryFromRow({ amount: 100, sharePercent: true }).sharePercent).toBeNull();
    expect(budgetEntryFromRow({ amount: 100, sharePercent: "40" }).sharePercent).toBe(40);
    expect(budgetEntryFromRow({ amount: 100, sharePercent: 60 }).sharePercent).toBe(60);
  });

  it("reads a line's dates, changes earliest first", () => {
    const row = {
      startMonth: "2027-01",
      endMonth: "2028-08",
      amountChanges: [
        { month: "2028-01", amount: "450" },
        { month: "2027-09", amount: 500 },
      ],
    };
    expect(budgetEntryFromRow({ amount: 600, ...row })).toMatchObject({
      startMonth: "2027-01",
      endMonth: "2028-08",
      amountChanges: [
        { month: "2027-09", amount: 500 },
        { month: "2028-01", amount: 450 },
      ],
    });
  });

  it("adds no date key to a line without readable dates", () => {
    for (const amountChanges of [
      null,
      "2027-01",
      [],
      [null, { month: "soon", amount: 1 }, { month: "2027-01" }, { month: "2027-01", amount: "x" }],
    ]) {
      const line = budgetEntryFromRow({ amount: 1, startMonth: "", endMonth: null, amountChanges });
      expect(Object.keys(line)).not.toEqual(
        expect.arrayContaining([expect.stringMatching(/Month|amountChanges/)]),
      );
    }
  });
});
