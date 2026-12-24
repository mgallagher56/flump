import { selectRecordedMonthComparison } from "@flump/finance-engine/accounts";
import { describe, expect, it } from "vite-plus/test";
import {
  accountChartSummary,
  accountChartTitle,
  accountMonthNote,
  balanceDateLine,
  basisSentence,
  changeByAccountCaption,
  changeMonths,
  comparedMonthsText,
  fewMonthsPrompt,
  formatSignedChange,
  heroSentences,
  historyChartSummary,
  historySourceLabel,
  historyChange,
  isaAllowanceRowId,
  historySummary,
  nextCheckInLine,
  notRecordedPrompt,
  ownerPageFor,
  pounds,
  recordedForSentence,
  sentences,
  spokenChange,
  studentLoanFootnote,
  typeLine,
} from "./accounts.js";

describe("pounds", () => {
  it("rounds half away from zero, as web's Intl does", () => {
    expect(pounds(2.5)).toBe("£3");
    expect(pounds(-2.5)).toBe("-£3");
  });

  it("rounds to whole pounds either way and never shows a signed zero", () => {
    expect(pounds(2.4)).toBe("£2");
    expect(pounds(-2.6)).toBe("-£3");
    expect(pounds(-0.4)).toBe("£0");
  });
});

describe("formatSignedChange", () => {
  it("signs a change after rounding it the same way", () => {
    expect(formatSignedChange(-2.5)).toBe("−£3");
    expect(formatSignedChange(2.5)).toBe("+£3");
    expect(formatSignedChange(0.4)).toBe("£0");
  });
});

describe("the accounts list and account page sentences", () => {
  it("says the student loan choice, with the UK repayment facts only under UK rules", () => {
    expect(studentLoanFootnote(true)).toBe(
      "Student loans are in this total and your net worth. Repayments come out of your pay as you earn, and any balance left at the end of the repayment term is written off.",
    );
    expect(studentLoanFootnote(false, false)).toBe("Student loans are not in your net worth.");
  });

  it("words the type under a name, with a joint share, unless the name says it", () => {
    expect(typeLine({ name: "Current account", type: "Current" })).toBeNull();
    expect(
      typeLine({ name: "Our home", type: "Property", ownership: "joint", sharePercent: 40 }),
    ).toBe("Property · Joint, 40%");
    expect(
      typeLine({ name: "ISA", type: "Investment", accountSubtype: "stocks_and_shares_isa" }),
    ).toBe("Stocks and shares ISA");
    expect(typeLine({ name: "x", type: "Bonds from a later backend" })).toBe(
      "Bonds from a later backend",
    );
  });

  it("dates the hero figure only when it is not a figure recorded this month", () => {
    const now = { month: 11, year: 2026 };
    expect(balanceDateLine(now, null)).toBe("No monthly balances recorded yet");
    expect(balanceDateLine(now, { month: 11, year: 2026 })).toBeNull();
    expect(balanceDateLine(now, { month: 10, year: 2026 })).toBe("As of October");
    expect(balanceDateLine(now, { month: 12, year: 2025, source: "calculated" })).toBe(
      "Calculated for December 2025",
    );
  });

  it("joins the hero's sentences, one alone as written", () => {
    expect(heroSentences(null, null)).toBeNull();
    expect(heroSentences("As of October", null)).toBe("As of October");
    expect(heroSentences("As of October", "Not counted.")).toBe("As of October. Not counted.");
  });

  it("says how a month's figure was given", () => {
    expect(accountMonthNote({ carried: true })).toBe("Saved balance");
    expect(accountMonthNote({ filled: true })).toBe("Carried forward");
    expect(accountMonthNote({ source: "calculated" })).toBe("Calculated");
    expect(accountMonthNote({ source: "confirmed" })).toBe("Confirmed");
    expect(accountMonthNote({ source: "manual" })).toBe("Recorded");
  });

  it("names the chart and words the change and the open dot", () => {
    expect(accountChartTitle("")).toBe("Account balance history");
    expect(accountChartSummary("2026-05", -300, true)).toBe(
      "Down £300 since May 2026. The open dot is this month's saved balance, not yet recorded.",
    );
    expect(accountChartSummary("2026-05", 100, true, true)).toBe(
      "Up £100 since May 2026. Filled dots mark months with a recorded balance. The open dot is this month's saved balance, not yet recorded.",
    );
    expect(accountChartSummary("2026-05", 0, false)).toBe("No change since May 2026.");
    expect(accountChartSummary(null, null, false)).toBe("");
  });

  it("counts months recorded and finds the page that owns an account", () => {
    expect(historySummary(1)).toBe("1 month recorded");
    expect(historySummary(4)).toBe("4 months recorded");
    expect(ownerPageFor("Mortgage")).toBe("mortgage");
    expect(ownerPageFor("Student Loan")).toBe("debts");
    expect(ownerPageFor("Current")).toBeNull();
  });
});

const compare = (from: string, to: string) => {
  const { comparison } = selectRecordedMonthComparison(
    [
      { month: from, netWorth: 1, allCarried: false },
      { month: to, netWorth: 2, allCarried: false },
    ],
    "2026-11",
  );
  return comparison ? comparedMonthsText(comparison) : null;
};

describe("the net worth history sentences", () => {
  it.each([
    [2575, "up", "£2,575", "up £2,575"],
    [-3000, "down", "£3,000", "down £3,000"],
    [0, "flat", "£0", "no change"],
  ])("words a change of %s", (change, direction, text, spoken) => {
    expect(historyChange(change)).toEqual({ direction, text, spoken });
  });

  it("names the months a change is between, with years only outside this one", () => {
    const { comparison } = selectRecordedMonthComparison(
      [
        { month: "2026-09", netWorth: 1, allCarried: false },
        { month: "2026-10", netWorth: 2, allCarried: false },
      ],
      "2026-11",
    );
    if (!comparison) {
      throw new Error("Two recorded months compare");
    }
    expect(changeMonths(comparison, "2026-11")).toBe("Change from September to October");
    expect(changeMonths(comparison, "2027-01")).toBe("Change from September to October 2026");
  });

  it("counts the months of history so far", () => {
    expect(fewMonthsPrompt(1)).toBe(
      "You have one month of history. The chart appears after your third check-in.",
    );
    expect(fewMonthsPrompt(3)).toBe(
      "You have 3 months of history. The chart appears after your third check-in.",
    );
    expect(fewMonthsPrompt(1, false)).toBe(
      "You have one month of history. The chart appears after three recorded months.",
    );
  });

  it("names the months compared, with both years across a year", () => {
    expect(compare("2026-09", "2026-10")).toBe("September to October 2026");
    expect(compare("2025-09", "2026-10")).toBe("September 2025 to October 2026");
  });

  it("words the check-in, basis and summary lines", () => {
    expect(notRecordedPrompt("November")).toBe("November check-in not done yet");
    expect(notRecordedPrompt("November", true)).toBe("November balances saved. Check-in not done");
    expect(basisSentence(["studentLoan"])).toBe("Not counting your student loan.");
    expect(basisSentence(["homeValueMissing"])).toBe(
      "A mortgaged property is not counted until you add its value.",
    );
    expect(sentences("Up £100 since July 2026", "", "Next.")).toBe(
      "Up £100 since July 2026. Next.",
    );
    expect(historyChartSummary("2026-05", 15_450, true, true)).toBe(
      "Up £15,450 since May 2026. Filled dots mark recorded months. The open dot is this month's saved balances, not yet recorded.",
    );
    expect(historyChartSummary("2026-05", -1200, false, false)).toBe("Down £1,200 since May 2026.");
    expect(recordedForSentence("2026-10", 800)).toBe("Net worth recorded for October 2026: £800.");
    expect(nextCheckInLine("2026-12-01")).toBe("Next check-in: 1 December 2026");
    expect(changeByAccountCaption("2026-09", "2026-10")).toBe(
      "Change by account, September 2026 to October 2026",
    );
  });

  it("names the first ISA by its name, never a child's or a word with isa in it", () => {
    const rows = [
      { id: "a", name: "Visa savings" },
      { id: "b", name: "Junior ISA", childMoney: true },
      { id: "c", name: "My ISAs" },
      { id: "d", name: "Cash ISA" },
    ];
    expect(isaAllowanceRowId(rows)).toBe("c");
    expect(isaAllowanceRowId(rows.slice(0, 2))).toBeUndefined();
  });

  it("speaks a change, and names only a figure that was not typed", () => {
    expect(spokenChange(1200)).toBe("up £1,200");
    expect(spokenChange(-300)).toBe("down £300");
    expect(spokenChange(0.4)).toBe("no change");
    expect(historySourceLabel("calculated")).toBe("Calculated");
    expect(historySourceLabel("confirmed")).toBe("Confirmed");
    expect(historySourceLabel("manual")).toBeUndefined();
  });
});
