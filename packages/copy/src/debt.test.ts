import { describe, expect, it } from "vite-plus/test";
import {
  acrossDebts,
  addRatePrompt,
  debtHeadline,
  debtRowDetail,
  debtTypeLabel,
  interestCompared,
  leftOverLabel,
  overdrawnCurrentSentence,
  overdrawnRowDetail,
  payExtraFigure,
  payExtraSummary,
  payingCaption,
  payoffMonthLink,
  PROMO_REVERT_ASSUMED_LINE,
  showAllDebts,
  zoneNoticeLead,
  zoneSummaryModified,
  zoneSummarySaved,
} from "./debt.js";

describe("the Debt page's words", () => {
  it("the overdrawn sentence, one account and several", () => {
    expect(overdrawnCurrentSentence(1, 350)).toBe(
      "Your current account is £350 below zero. That is counted in your net worth on Home.",
    );
    expect(overdrawnCurrentSentence(2, 1200)).toBe(
      "Your current accounts are £1,200 below zero in total. That is counted in your net worth on Home.",
    );
  });

  it("the summary's counts and the rate prompt", () => {
    expect(acrossDebts(1)).toBe("Across 1 debt");
    expect(acrossDebts(3)).toBe("Across 3 debts");
    expect(payingCaption(true)).toBe("Minimum payments, some are estimates");
    expect(payingCaption(false)).toBe("Minimum payments");
    expect(addRatePrompt(1, 1)).toBe("Add the rate for your debt to see your debt-free date");
    expect(addRatePrompt(2, 3)).toBe("Add the rate for 2 debts to see your debt-free date");
    expect(PROMO_REVERT_ASSUMED_LINE).toBe(
      "After a 0% deal ends we assume 24.9% APR, as no rate for after the deal is saved.",
    );
  });

  it("a row's detail line and the overdrawn row", () => {
    expect(debtTypeLabel("car_finance")).toBe("Car finance or HP");
    expect(debtTypeLabel(undefined)).toBe("Other");
    expect(
      debtRowDetail({
        type: "credit_card",
        aprKnown: false,
        creditLimitGbp: 3000,
        promoAprExpiryDate: "2027-01-01",
      }),
    ).toBe("Credit card · Rate not added · Limit £3,000 · 0% until 1 Jan 2027");
    expect(overdrawnRowDetail(500)).toBe("Current account below zero · Overdraft limit £500");
    expect(overdrawnRowDetail(null)).toBe("Current account below zero");
  });

  it("a row's link to the month to finish by, set and not set", () => {
    expect(payoffMonthLink("Card")).toEqual({
      label: "Set a month to finish by",
      spoken: "Set a month to finish by for Card",
    });
    expect(payoffMonthLink("Card", "2027-06-01")).toEqual({
      label: "Paid off by June 2027",
      spoken: "Card: Paid off by June 2027",
    });
    expect(showAllDebts(10)).toBe("Show all 10 debts");
  });

  it("the what-if zone's notice and summaries", () => {
    const noBudget =
      "We do not know what you have left over each month, so these results assume you can afford the extra payment you choose.";
    const noRate =
      "Some debts have no APR set, so the estimate uses 0% for them and the real dates may be later.";
    expect(zoneNoticeLead(true, true)).toBe(`${noBudget} ${noRate}`);
    expect(zoneNoticeLead(true, false)).toBe(noBudget);
    expect(zoneNoticeLead(false, true)).toBe(noRate);
    expect(zoneNoticeLead(false, false)).toBeUndefined();
    expect(debtHeadline("January 2030", 1234)).toBe(
      "debt-free by January 2030, total interest £1,234",
    );
    expect(zoneSummaryModified(100, "x")).toBe("Your illustration: £100 extra a month, x.");
    expect(zoneSummarySaved(9600, 305)).toBe(
      "Starting from your debts of £9,600 and minimum payments of £305 a month.",
    );
  });

  it("pay extra's result", () => {
    expect(leftOverLabel(135)).toBe("Try £135 a month");
    expect(payExtraFigure({ kind: "sooner", months: 10 })).toEqual({
      leadIn: "Debt-free",
      figure: "10 months sooner",
    });
    expect(payExtraFigure({ kind: "paid-off-in", months: 27 })).toEqual({
      leadIn: "Paid off in",
      figure: "2 years 3 months",
    });
    expect(payExtraFigure({ kind: "not-paid-off" })).toEqual({
      figure: "Not paid off in this estimate",
    });
    expect(payExtraFigure({ kind: "same" })).toEqual({ figure: "The same debt-free date" });
    expect(interestCompared(658)).toBe("Interest compared with minimum payments only: £658 less.");
    expect(interestCompared(0)).toBe("Interest compared with minimum payments only: no change.");
    expect(payExtraSummary(27, 812, "Highest rate first")).toBe(
      "Illustration: paid off in 2 years 3 months, £812 interest, paying the highest rate first.",
    );
  });
});
