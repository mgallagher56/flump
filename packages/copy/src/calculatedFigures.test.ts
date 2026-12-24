import type { CalculatedInterestOffer } from "@flump/finance-engine/self-assessment";
import { describe, expect, it } from "vite-plus/test";
import {
  calculatedFigureLines,
  rateDatesIntro,
  recordFromCalculatedFigure,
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
