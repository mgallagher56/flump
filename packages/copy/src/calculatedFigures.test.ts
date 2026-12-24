import type { CalculatedInterestOffer } from "@flump/finance-engine/self-assessment";
import { describe, expect, it } from "vite-plus/test";
import {
  calculatedFigureAmount,
  calculatedFigureLabel,
  calculatedFigureLines,
  forAccount,
  rateDatesIntro,
  rateDatesLabel,
  rateDatesOnlyLine,
  rateDatesTitle,
  rateFrom,
  rateName,
  rateUntil,
  recordFromCalculatedFigure,
  removeRate,
} from "./calculatedFigures.js";

const offer: CalculatedInterestOffer = {
  kind: "mortgage_interest",
  accountId: "m1",
  accountName: "Flat 2 mortgage",
  ratePct: 4.5,
  amount: 6750,
  sharePercent: 100,
  ratePeriods: [],
  usesRatePeriods: false,
  usesAccountRate: true,
  accountRatePct: 4.5,
  accountVersion: null,
};

describe("calculatedFigureLines", () => {
  it("says savings interest paid once a year may count in another year", () => {
    expect(calculatedFigureLines({ ...offer, kind: "savings_interest", ratePct: 4.25 })).toEqual([
      "An estimate from this account's monthly balances and its 4.25% rate. Interest paid once a year may count in a different tax year.",
    ]);
  });

  it("names the rates the mortgage estimate rests on", () => {
    expect(calculatedFigureLines(offer)[0]).toContain("its 4.5% rate");
    expect(calculatedFigureLines({ ...offer, usesRatePeriods: true })[0]).toContain(
      "the rates you set for each date range and its 4.5% rate on other days",
    );
    expect(
      calculatedFigureLines({ ...offer, usesRatePeriods: true, usesAccountRate: false })[0],
    ).toContain("balances and the rates you set for each date range.");
  });

  it("suggests rate dates only where they can be set", () => {
    expect(calculatedFigureLines(offer)[1]).toContain("set the dates of each rate");
    expect(calculatedFigureLines({ ...offer, closed: true })[1]).not.toContain("set the dates");
  });
});

it("a confirmed figure becomes one yearly record linked to its account", () => {
  expect(recordFromCalculatedFigure(offer, "2026/27")).toMatchObject({
    source: "rental",
    type: "expense",
    category: "mortgage_interest",
    amount: 6750,
    date: "2026-04-06",
    frequency: "annual",
    accountId: "m1",
  });
  expect(
    recordFromCalculatedFigure({ ...offer, kind: "savings_interest" }, "2026/27"),
  ).toMatchObject({ source: "savings", type: "income", category: "savings_interest" });
});

it("a mortgage with no rate of its own needs every day covered", () => {
  expect(rateDatesIntro(null, "2026/27")).toContain("from 1 April 2026 to 31 March 2027");
  expect(rateDatesIntro(5.1, "2026/27")).toContain("this mortgage's 5.1% rate");
});

it("names each estimate, with its pence, and the account its button acts on", () => {
  expect(calculatedFigureLabel("mortgage_interest", "2026/27")).toBe(
    "Estimated mortgage interest for 2026/27",
  );
  expect(calculatedFigureLabel("savings_interest", "2026/27")).toBe(
    "Estimated savings interest for 2026/27",
  );
  expect(calculatedFigureAmount({ amount: 1234.5 })).toBe("£1,234.50");
  expect(forAccount("Set rate dates", "Flat 2")).toBe("Set rate dates: Flat 2");
});

describe("a mortgage's rate dates", () => {
  it("says why there is no estimate", () => {
    expect(rateDatesOnlyLine("recorded", "2026/27")).toContain("is already recorded");
    expect(rateDatesOnlyLine("noEstimate", "2026/27")).toContain(
      "There is no interest estimate for 2026/27 yet.",
    );
  });

  it("offers to edit dates that are set, and to set them where there are none", () => {
    expect(rateDatesLabel({ ratePeriods: [] })).toBe("Set rate dates");
    expect(
      rateDatesLabel({
        ratePeriods: [{ startDate: "2026-04-06", endDate: "2026-09-30", ratePct: 2 }],
      }),
    ).toBe("Edit rate dates");
  });

  it("names every row's controls apart", () => {
    expect(rateDatesTitle("Flat 2")).toBe("Rate dates: Flat 2");
    expect([rateName, rateFrom, rateUntil, removeRate].map((name) => name(2))).toEqual([
      "Rate 2",
      "Rate 2 from",
      "Rate 2 until",
      "Remove rate 2",
    ]);
  });
});
