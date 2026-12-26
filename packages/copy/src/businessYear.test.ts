import { businessYear } from "@flump/finance-engine/business-money";
import { describe, expect, it } from "vite-plus/test";
import {
  BUSINESS_YEAR as COPY,
  businessPeriodProblems,
  businessYearFigures,
} from "./businessYear.js";

describe("businessPeriodProblems", () => {
  it.each([
    ["2026-01-01", "2026-12-31", {}],
    ["2027-07-01", "2028-12-31", {}],
    ["", "2026-12-31", { from: COPY.fromMissing }],
    ["2026-01-01", "", { to: COPY.toMissing }],
    ["", "", { from: COPY.fromMissing, to: COPY.toMissing }],
    ["2026-01-02", "2026-01-01", { to: COPY.toBefore }],
    ["2027-07-01", "2029-01-02", { to: COPY.toFar }],
  ])("%s to %s", (from, to, problems) => {
    expect(businessPeriodProblems({ from, to })).toEqual(problems);
  });
});

it("says what a pack will hold, with the payments that have no receipt", () => {
  const payment = { amount: 10, paidOn: "2026-03-01", paidBy: "owner" as const };
  const year = businessYear(
    {
      payments: [
        { ...payment, receiptFilename: "a.pdf" },
        { ...payment, receiptFilename: null },
      ],
      moneyIn: [{ amount: 50, receivedOn: "2026-03-02", kind: "sales" as const }],
    },
    { from: "2026-01-01", to: "2026-12-31" },
  );
  expect(businessYearFigures(year).map((f) => [f.id, "count" in f ? f.count : f.amount])).toEqual([
    ["payments", 2],
    ["no-receipt", 1],
    ["paid", 20],
    ["sales", 50],
    ["owed", 20],
  ]);
});
