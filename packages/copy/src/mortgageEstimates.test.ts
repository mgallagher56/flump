import { describe, expect, it } from "vite-plus/test";
import {
  aMonth,
  bandHelper,
  depositLabel,
  depositValue,
  housingFactValue,
  incomeNote,
  paymentNote,
  resultAnnouncement,
  spanText,
  staleNotice,
  stampDutyAnnouncement,
  stampDutyDates,
  stampDutyLabel,
} from "./mortgageEstimates.js";

describe("the Mortgage estimates page's words", () => {
  it("the monthly amounts and the housing fact", () => {
    expect(aMonth(300)).toBe("£300 a month");
    expect(housingFactValue(1250, true)).toBe("£1,250 a month (estimate)");
    expect(housingFactValue(950, false)).toBe("£950 a month");
    expect(housingFactValue(700, false, true)).toBe("£700 a month, your share");
  });

  it("the rate helper, the stale notice and the payment note", () => {
    expect(bandHelper(4.15, 4.6, "November 2026")).toBe(
      "Using 4.15% to 4.6%. Assumption: rates seen in November 2026 for this loan to value. You can change it.",
    );
    expect(staleNotice("November 2026")).toBe(
      "These rates are from November 2026, more than six months ago. You can type a current rate.",
    );
    // 235 months is 19.58 years.
    expect(paymentNote(235 / 12)).toBe(
      "This assumes a repayment mortgage over 19.58 years with no fees and one rate for the whole term.",
    );
  });

  it("the estimate spans and the deposit row, one value and a range", () => {
    expect(spanText({ kind: "range", low: 208_000, high: 234_000 })).toBe("~£208,000 to ~£234,000");
    expect(depositLabel(40_000)).toBe("With a £40,000 deposit");
    expect(
      depositValue({
        depositGbp: 40_000,
        propertyPrice: { kind: "one", value: 211_059 },
        loanToValuePct: { kind: "one", value: 81 },
      }),
    ).toBe("Property price ~£211,000, loan to value 81%");
    expect(
      depositValue({
        depositGbp: 40_000,
        propertyPrice: { kind: "range", low: 208_400, high: 214_600 },
        loanToValuePct: { kind: "range", low: 81, high: 81 },
      }),
    ).toBe("Property price ~£208,000 to ~£215,000, loan to value 81% to 81%");
  });

  it("the income note and the result read out", () => {
    expect(incomeNote(52_000, 4, 4.5)).toBe(
      "Based on £52,000 yearly income at 4 to 4.5 times income.",
    );
    expect(resultAnnouncement("Estimated borrowing range", "~£208,000")).toBe(
      "Estimated borrowing range, ~£208,000",
    );
  });

  it("the stamp duty lines", () => {
    expect(stampDutyLabel("Land Transaction Tax")).toBe("Estimated Land Transaction Tax");
    expect(stampDutyDates("1 April 2025", "22 November 2026")).toBe(
      "Rates in effect from 1 April 2025. Sources checked on 22 November 2026.",
    );
    expect(stampDutyAnnouncement("Estimated stamp duty", "~£5,000")).toBe(
      "Illustration: Estimated stamp duty ~£5,000",
    );
  });
});
