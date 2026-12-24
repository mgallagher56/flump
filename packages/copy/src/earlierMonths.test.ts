import { describe, expect, it } from "vite-plus/test";
import {
  balancesForMonth,
  earlierMonthField,
  monthHasBalancesText,
  nothingRecordedText,
  readyToSaveText,
  savedBalances,
  savedMonthText,
  savedNowText,
  statusText,
} from "./earlierMonths.js";

describe("the words around an earlier month", () => {
  it("says what was saved, and what was left empty", () => {
    expect(savedBalances("2026-11", 4, 0)).toEqual({ title: "Balances saved for November 2026" });
    expect(savedBalances("2026-11", 1, 2)).toEqual({
      title: "1 balance saved for November 2026",
      description: "Accounts you left empty are unchanged. You can add them any time.",
    });
    expect(savedBalances("2026-11", 2, 1).title).toBe("2 balances saved for November 2026");
  });

  it("words an empty earlier month and a saved one", () => {
    expect(nothingRecordedText("2024-06", "£640.00", "2024-03")).toBe(
      "Nothing recorded for June 2024. It was £640.00 in March 2024",
    );
    expect(nothingRecordedText("2024-06", -120.5, "2024-03")).toBe(
      "Nothing recorded for June 2024. It was -£120.50 in March 2024",
    );
    expect(savedMonthText("2024-06", "2024-05")).toBe(
      "Balances saved for June 2024. Now showing May 2024.",
    );
    expect(savedMonthText("2024-06", "2024-06")).toBe("Balances saved for June 2024.");
  });

  it("describes account states with no overdue wording", () => {
    expect(statusText("notUpdated", "2026-11", "2026-09")).toBe("Not updated since September 2026");
    expect(statusText("notUpdated", "2026-11", null)).toBe("No balance recorded yet");
    expect(statusText("noHistory", "2026-11", null, "2026-11")).toBe("No balance recorded yet");
    expect(statusText("noHistory", "2026-10", null, "2026-11")).toBe(
      "Nothing recorded for October 2026",
    );
    expect(statusText("noHistory", "2026-10", null)).toBe("No balance recorded yet");
    expect(statusText("recorded", "2026-11", "2026-11")).toBe("Recorded for November 2026");
    expect(statusText("connected", "2026-11", null)).toBe("Connected: updates from your bank");
  });

  it("names the month, the field and how many balances are ready", () => {
    expect(balancesForMonth("2026-09")).toBe("Balances for September 2026");
    expect(monthHasBalancesText("2026-10")).toBe(
      "October 2026 already has balances. Saving replaces the ones shown.",
    );
    expect(earlierMonthField("Mortgage", true)).toBe("Mortgage: amount owed");
    expect(earlierMonthField("Mortgage", false)).toBe("Mortgage: balance");
    expect(readyToSaveText(3, 3)).toBe("3 of 3 balances ready to save.");
    expect(readyToSaveText(1, 3)).toBe(
      "1 of 3 balances ready to save. Empty ones are left as they are.",
    );
    expect(savedNowText(1250.4)).toBe("Saved now: £1,250.40");
  });
});
