import { describe, expect, it } from "vite-plus/test";
import {
  allowanceLine,
  ASK_COPY,
  fallbackLine,
  formatResetDay,
  limitLine,
  missingLine,
  questionsLeft,
  slotLabel,
} from "./ask-copy.js";

describe("ask copy", () => {
  it("counts the questions left, never below zero", () => {
    // 3 allowed, 1 used: 2. 3 allowed, 5 used (allowance cut): 0, not -2.
    expect(questionsLeft({ used: 1, limit: 3 })).toBe(2);
    expect(questionsLeft({ used: 3, limit: 3 })).toBe(0);
    expect(questionsLeft({ used: 5, limit: 3 })).toBe(0);
  });

  it("drops the count when the allowance is unknown", () => {
    expect(allowanceLine(2, 3)).toBe("Written by AI from your figures. 2 of 3 left this month.");
    for (const [left, limit] of [
      [null, null],
      [2, null],
      [null, 3],
    ] as const) {
      expect(allowanceLine(left, limit)).toBe("Written by AI from your figures.");
    }
  });

  it("reads the reset day as a calendar date", () => {
    expect(formatResetDay("2027-01-01")).toBe("1 January");
    expect(formatResetDay("2026-12-01")).toBe("1 December");
    // Any day of the month, and a day only a leap year has.
    expect(formatResetDay("2027-03-15")).toBe("15 March");
    expect(formatResetDay("2028-02-29")).toBe("29 February");
    expect(limitLine(3, "2027-01-01")).toBe(
      "You've used your 3 questions this month. They reset on 1 January.",
    );
    expect(limitLine(1, "2027-02-01")).toBe(
      "You've used your 1 question this month. They reset on 1 February.",
    );
    expect(limitLine(null, "2027-01-01")).toBe(
      "You've used your questions this month. They reset on 1 January.",
    );
  });

  it("names the first missing figure it knows, with where to add it", () => {
    expect(missingLine(["somethingNew", "budgetIncome"])).toEqual({
      text: "Add your income to your budget to get this answer.",
      link: { page: "budget", label: "Open Budget" },
    });
    expect(missingLine(["budget"]).text).toBe("Add your budget to get this answer.");
    expect(missingLine(["budgetEssentials"]).text).toBe(
      "Add your Essential budget lines to get this answer.",
    );
    expect(missingLine(["somethingNew"])).toEqual({
      text: "Add the figures this question needs to get this answer.",
      link: null,
    });
  });

  it("names figure slots by Flump's names", () => {
    expect(slotLabel("left_over")).toBe("Left over");
    expect(slotLabel("short_by")).toBe("Short by");
    expect(slotLabel("not_essential")).toBe("Not marked Essential");
    expect(slotLabel("category_2_monthly")).toBe("Budget category 2");
    expect(slotLabel("line_4_monthly")).toBe("Budget line 4");
    expect(slotLabel("some_new_figure")).toBe("Some new figure");
    expect(slotLabel("category_12_monthly")).toBe("Budget category 12");
    expect(slotLabel("line_10_monthly")).toBe("Budget line 10");
  });

  it("reads an id that only looks numbered as words", () => {
    expect(slotLabel("top_category_2_monthly")).toBe("Top category 2 monthly");
    expect(slotLabel("category_2_monthly_average")).toBe("Category 2 monthly average");
    expect(slotLabel("top_line_4_monthly")).toBe("Top line 4 monthly");
    expect(slotLabel("line_4_monthly_average")).toBe("Line 4 monthly average");
  });

  it("says when to come back by why there was no answer", () => {
    // Busy passes in minutes, the daily limit tomorrow; the rest can be tried again at once.
    expect(fallbackLine("busy")).toBe(ASK_COPY.failed.busy);
    expect(fallbackLine("limit")).toBe(ASK_COPY.failed.dailyLimit);
    for (const reason of ["check_failed", "refused", "error"] as const) {
      expect(fallbackLine(reason)).toBe(ASK_COPY.failed.fallback);
    }
  });
});
