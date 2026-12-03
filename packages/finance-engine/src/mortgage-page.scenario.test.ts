// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { scenarioMonthlyPayment, selectOverpayment } from "./mortgage-page.js";

/** Midday in London, so the London month is the one named whatever the machine's zone. */
const NOV_2026 = new Date("2026-11-20T12:00:00Z");
const JAN_2026 = new Date("2026-01-10T12:00:00Z");

describe("scenarioMonthlyPayment", () => {
  it("adds the overpayment to the payment at the scenario's figures", () => {
    // Interest-only: 100,000 x 6% / 12 = 500 a month; with 150 extra, 650.
    expect(
      scenarioMonthlyPayment(
        { loanAmount: 100_000, interestRate: 6, remainingTerm: 25, overpayment: 150 },
        "interest-only",
      ),
    ).toEqual({ payment: 500, withOverpayment: 650 });
  });

  it("reads a missing rate as no payment, so only the overpayment is left", () => {
    expect(
      scenarioMonthlyPayment(
        { loanAmount: 100_000, interestRate: 0, remainingTerm: 25, overpayment: 150 },
        "repayment",
      ),
    ).toEqual({ payment: 0, withOverpayment: 150 });
  });
});

describe("selectOverpayment", () => {
  it("gives the payment with the extra, the rounded saving and a row a year", () => {
    const out = selectOverpayment(
      { loanAmount: 100_000, interestRate: 6, remainingTerm: 2, overpayment: 1_000 },
      "interest-only",
      NOV_2026,
    );
    // Interest-only at 6%: 500 a month scheduled, 1,500 with the extra 1,000.
    expect(out?.paymentWithExtra).toBe(1_500);
    // Without the extra the whole loan stays owed: 24 x 500 = 12,000 interest. With it the balance
    // falls 1,000 a month, so interest is 0.5% of 100,000 + 99,000 + ... + 77,000 =
    // 0.005 x (24 x 100,000 - 1,000 x 276) = 10,620. Saved 1,380, which rounds to itself.
    expect(out?.result.interestSaved).toBeCloseTo(1_380, 6);
    expect(out?.interestSavedEstimate).toBe(1_380);
    // Rows at 0, 12 and 24 months: November 2026, 2027 and 2028; 24 is a whole year, so no end row.
    expect(out?.rows).toEqual([
      { monthIndex: 0, year: 2026, month: 11, standard: 100_000, overpay: 100_000 },
      { monthIndex: 12, year: 2027, month: 11, standard: 100_000, overpay: 88_000 },
      { monthIndex: 24, year: 2028, month: 11, standard: 100_000, overpay: 76_000 },
    ]);
  });

  it("adds the end of the term as a row when it falls in a later year", () => {
    const out = selectOverpayment(
      { loanAmount: 100_000, interestRate: 6, remainingTerm: 2.5, overpayment: 1_000 },
      "interest-only",
      NOV_2026,
    );
    // 30 months from November 2026 is May 2029, a year after the last whole-year row (2028).
    expect(out?.rows.map((r) => [r.monthIndex, r.year, r.month, r.overpay])).toEqual([
      [0, 2026, 11, 100_000],
      [12, 2027, 11, 88_000],
      [24, 2028, 11, 76_000],
      [30, 2029, 5, 70_000],
    ]);
  });

  it("puts the end of the term in place of the last row when it is the same year", () => {
    const out = selectOverpayment(
      { loanAmount: 100_000, interestRate: 6, remainingTerm: 2.5, overpayment: 1_000 },
      "interest-only",
      JAN_2026,
    );
    // From January 2026: rows in January 2026, 2027 and 2028; the end, July 2028, replaces the last.
    expect(out?.rows.map((r) => [r.monthIndex, r.year, r.month])).toEqual([
      [0, 2026, 1],
      [12, 2027, 1],
      [30, 2028, 7],
    ]);
  });

  it("in GMT the London month is the UTC month: 23:30 UTC on 31 October is still October", () => {
    // 2026-10-31T23:30Z is 31 October in London (GMT from 25 October), so October; an hour later,
    // 1 November 00:30 London, November. Both instants are in GMT, so a UTC reading would pass
    // too: the British Summer Time and year-end cases below are what pin the London month.
    const october = selectOverpayment(
      { loanAmount: 100_000, interestRate: 6, remainingTerm: 1, overpayment: 0 },
      "interest-only",
      new Date("2026-10-31T23:30:00Z"),
    );
    expect(october?.rows[0]).toMatchObject({ year: 2026, month: 10 });
    const november = selectOverpayment(
      { loanAmount: 100_000, interestRate: 6, remainingTerm: 1, overpayment: 0 },
      "interest-only",
      new Date("2026-11-01T00:30:00Z"),
    );
    // 12 months on from November 2026 is November 2027.
    expect(november?.rows.map((r) => [r.year, r.month])).toEqual([
      [2026, 11],
      [2027, 11],
    ]);
  });

  const firstRow = (iso: string) =>
    selectOverpayment(
      { loanAmount: 100_000, interestRate: 6, remainingTerm: 1, overpayment: 0 },
      "interest-only",
      new Date(iso),
    )?.rows[0];

  it("in British Summer Time the month turns at 23:00 UTC, as London's does", () => {
    // 22:30 UTC on 30 June is 23:30 BST, still June in London; 23:30 UTC is 00:30 BST on 1 July.
    expect(firstRow("2026-06-30T22:30:00Z")).toMatchObject({ year: 2026, month: 6 });
    expect(firstRow("2026-06-30T23:30:00Z")).toMatchObject({ year: 2026, month: 7 });
  });

  it("at the year end the London year turns with the month", () => {
    // In GMT: 23:30 on 31 December is still December 2026; 00:30 on 1 January is January 2027.
    expect(firstRow("2026-12-31T23:30:00Z")).toMatchObject({ year: 2026, month: 12 });
    expect(firstRow("2027-01-01T00:30:00Z")).toMatchObject({ year: 2027, month: 1 });
  });

  it("the start month decides whether the end of a 2.5 year term replaces or follows the last row", () => {
    const indexes = (iso: string) =>
      selectOverpayment(
        { loanAmount: 100_000, interestRate: 6, remainingTerm: 2.5, overpayment: 0 },
        "interest-only",
        new Date(iso),
      )?.rows.map((r) => r.monthIndex);
    // London June 2026: rows June 2026, 2027, 2028; the end, 30 months on, is December 2028, the
    // same year as the 24-month row, so it replaces it: 0, 12, 30.
    expect(indexes("2026-06-30T22:30:00Z")).toEqual([0, 12, 30]);
    // London July 2026: rows July 2026, 2027, 2028; the end is January 2029, a later year, so it
    // follows: 0, 12, 24, 30.
    expect(indexes("2026-06-30T23:30:00Z")).toEqual([0, 12, 24, 30]);
  });

  it("a repayment loan is paid down to 0 by the end of its term", () => {
    const out = selectOverpayment(
      { loanAmount: 12_000, interestRate: 6, remainingTerm: 1, overpayment: 0 },
      "repayment",
      JAN_2026,
    );
    // One year: rows at month 0 (the whole 12,000) and month 12 (paid off, 0).
    expect(out?.rows.map((r) => [r.standard, r.overpay])).toEqual([
      [12_000, 12_000],
      [0, 0],
    ]);
    // With no extra the payment with the extra is the scheduled payment itself.
    expect(out?.paymentWithExtra).toBe(out?.result.monthlyScheduled);
  });

  it.each([
    ["no balance", { loanAmount: 0, interestRate: 6, remainingTerm: 2, overpayment: 0 }],
    ["no rate", { loanAmount: 100_000, interestRate: 0, remainingTerm: 2, overpayment: 0 }],
    ["no term", { loanAmount: 100_000, interestRate: 6, remainingTerm: 0, overpayment: 0 }],
    [
      "a negative balance",
      { loanAmount: -100_000, interestRate: 6, remainingTerm: 2, overpayment: 0 },
    ],
    [
      "a negative rate",
      { loanAmount: 100_000, interestRate: -6, remainingTerm: 2, overpayment: 0 },
    ],
    [
      "a negative term",
      { loanAmount: 100_000, interestRate: 6, remainingTerm: -2, overpayment: 0 },
    ],
  ])("is null with %s", (_name, values) => {
    expect(selectOverpayment(values, "repayment", NOV_2026)).toBeNull();
  });
});
