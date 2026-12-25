// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  CHECK_IN_COPY,
  checkInChangeText,
  checkInMoney,
  checkInNetWorthChange,
  checkInProgress,
  checkInWholeTotal,
  doneText,
  formatMonthInBrief,
  formatSignedChange,
  formatWarmConfirmation,
  lastFigureText,
  spokenChange,
} from "./snapshotCopy";

const facts = (month: string, previousMonth: string) =>
  formatMonthInBrief(month, { change: 7000, debtsChange: -200, previousMonth, changed: [] })?.facts;

describe("snapshot copy", () => {
  it("formats changes with a sign and a true minus", () => {
    expect(formatSignedChange(1200)).toBe("+\u2060£1,200");
    expect(formatSignedChange(-300.4)).toBe("−\u2060£300");
    expect(formatSignedChange(0.2)).toBe("£0");
  });

  it("words a change the same whether it went up or down (advice policy R1)", () => {
    expect(spokenChange(500)).toBe("up £500");
    expect(spokenChange(-500)).toBe("down £500");
    expect(spokenChange(0)).toBe("no change");
  });
});

describe("check-in copy", () => {
  it("states the saved current balance that No change keeps, or no figure", () => {
    expect(lastFigureText(3360)).toBe("Current balance: £3,360");
    expect(lastFigureText(3412.5)).toBe("Current balance: £3,412.50");
    expect(lastFigureText(null)).toBe("No balance recorded yet");
  });

  it("words a done step as a plain status", () => {
    expect(doneText("updated", 3400)).toBe("Updated £3,400");
    expect(doneText("noChange", 3400)).toBe("No change");
    expect(doneText("calculated", 185_447.4)).toBe("Calculated £185,447");
    expect(checkInProgress(3, 8)).toBe("3 of 8");
    expect(checkInMoney(-250)).toBe("−£250");
  });

  it("states net worth against last month the same way in both directions", () => {
    expect(checkInWholeTotal(231_400.4)).toBe("£231,400");
    expect(checkInWholeTotal(-4200)).toBe("−£4,200");
    expect(checkInNetWorthChange(1250, "2026-10")).toBe("Up £1,250 on October 2026.");
    expect(checkInNetWorthChange(-1250, "2026-10")).toBe("Down £1,250 on October 2026.");
    expect(checkInNetWorthChange(0.3, "2026-10")).toBe("The same as October 2026.");
    expect(checkInNetWorthChange(null, "2026-10")).toBeNull();
  });

  it("states each change from the old figure to the new one in whole pounds", () => {
    expect(checkInChangeText(3400, 3450.6)).toBe("£3,400 to £3,451");
    expect(checkInChangeText(null, 3450)).toBe("£3,450");
  });

  it("uses no verdict words, exclamation marks, em dashes or ampersands", () => {
    const all = [
      ...Object.values(CHECK_IN_COPY),
      checkInNetWorthChange(50, "2026-10"),
      checkInNetWorthChange(-50, "2026-10"),
    ].join(" ");
    expect(all).not.toMatch(/well done|great|good|bad|only|just|congrat|behind|overdue/i);
    expect(all).not.toMatch(/[!—&]/);
  });

  it("formats E35 Set 1 warm confirmations with identical wording regardless of direction or starting point", () => {
    expect(formatWarmConfirmation({ kind: "checkInFinished", month: "2026-11" })).toBe(
      "November is checked in.",
    );
    expect(formatWarmConfirmation({ kind: "setupStepFinished", step: "budget" })).toBe(
      "Budget added.",
    );
    expect(formatWarmConfirmation({ kind: "setupComplete" })).toBe(
      "Everything on your dashboard now uses your own figures.",
    );
    expect(formatWarmConfirmation({ kind: "firstAccountAdded" })).toBe("Your first account is in.");
  });
});

describe("formatMonthInBrief", () => {
  it("heads the facts with the month name and no full stop (copy guide: headings)", () => {
    const brief = formatMonthInBrief("2026-11", {
      change: 150,
      previousMonth: "2026-10",
      changed: [],
    });
    expect(brief?.heading).toBe("November in brief");
    expect(brief?.facts).toEqual(["Net worth changed by +\u2060£150.", "No accounts added."]);
  });

  it("returns null when there is nothing to say", () => {
    expect(
      formatMonthInBrief("2026-11", { change: null, previousMonth: "2026-10", changed: [] }),
    ).toBeNull();
  });

  it("says since when for a change from further back than the month before", () => {
    expect(facts("2026-12", "2025-12")).toEqual([
      "Net worth changed by +\u2060£7,000 since December 2025.",
      "Debts changed by −\u2060£200 since December 2025.",
      "No accounts added.",
    ]);
    expect(facts("2027-01", "2026-12")).toEqual([
      "Net worth changed by +\u2060£7,000.",
      "Debts changed by −\u2060£200.",
      "No accounts added.",
    ]);
  });
});
