// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  rentalShareLines,
  rentalShareNotice,
  selfAssessmentBillDueDate,
  taxYearFromParam,
  taxYearToParam,
} from "./self-assessment-page.js";
import type { SelfAssessmentAccount } from "./self-assessment-page.js";
import type { TaxRecord } from "./tax-calculator.js";

/**
 * Web's own tests of the helpers that moved here (E12 S13 PR 2), carried over with their expected
 * values unchanged: `features/tax/linkedAccounts.test.ts` (rental share notice and lines),
 * `features/tax/source-pages.test.ts` (the year param) and `TaxHeadline.test.tsx` (the due date).
 */

const flat: SelfAssessmentAccount = {
  id: "p1",
  name: "Flat 2",
  type: "Property",
  accountSubtype: "rental",
  ownership: "joint",
  sharePercent: 50,
};
const btl: SelfAssessmentAccount = {
  id: "m1",
  name: "Flat 2 mortgage",
  type: "Mortgage",
  accountSubtype: null,
  linkedAccountId: "p1",
};

const record = (over: Partial<TaxRecord>): TaxRecord => ({
  id: "r",
  type: "expense",
  source: "rental",
  category: "mortgage_interest",
  name: "x",
  amount: 100,
  frequency: "annual",
  date: "2026-04-06",
  endDate: null,
  notes: null,
  receiptFilename: null,
  receiptMimeType: null,
  receiptData: null,
  userId: "u",
  createdAt: "2026-04-06T00:00:00.000Z",
  updatedAt: "2026-04-06T00:00:00.000Z",
  ...over,
});

describe("rentalShareNotice", () => {
  const rent = record({ type: "income", category: "rental_income", accountId: null });

  it("says rent counts in full when no rental property is saved", () => {
    expect(rentalShareNotice([], [rent], "2026/27")).toBe("no-rental-property");
  });
  it("asks for links when rental properties have different shares", () => {
    const other = { ...flat, id: "p2", sharePercent: 100, ownership: "sole" };
    expect(rentalShareNotice([flat, other], [rent], "2026/27")).toBe("shares-differ");
  });
  it("says nothing with one rental property, or when every rental record is linked", () => {
    expect(rentalShareNotice([flat], [rent], "2026/27")).toBeNull();
    const other = { ...flat, id: "p2", sharePercent: 100, ownership: "sole" };
    expect(rentalShareNotice([flat, other], [{ ...rent, accountId: "p1" }], "2026/27")).toBeNull();
  });
  it("says nothing without rental records in the year", () => {
    expect(rentalShareNotice([], [], "2026/27")).toBeNull();
  });
});

describe("rentalShareLines", () => {
  it("names each linked property and the share it uses", () => {
    const rent = record({ type: "income", category: "rental_income", accountId: "p1" });
    expect(rentalShareLines([flat, btl], [rent], "2026/27")).toEqual([
      { accountId: "p1", name: "Flat 2", sharePercent: 50 },
    ]);
  });
  it("names the one rental property when unlinked records use its share", () => {
    const rent = record({ type: "income", category: "rental_income", accountId: null });
    expect(rentalShareLines([flat], [rent], "2026/27")).toEqual([
      { accountId: "p1", name: "Flat 2", sharePercent: 50 },
    ]);
  });
  it("names none when the records are counted in full with no property", () => {
    const rent = record({ type: "income", category: "rental_income", accountId: null });
    expect(rentalShareLines([], [rent], "2026/27")).toEqual([]);
  });
});

describe("the year param", () => {
  it("carries the tax year in the link as 2026-27", () => {
    expect(taxYearToParam("2026/27")).toBe("2026-27");
  });

  it("reads a supported year back and ignores anything else", () => {
    expect(taxYearFromParam("2026-27")).toBe("2026/27");
    expect(taxYearFromParam("2026/27")).toBeNull();
    expect(taxYearFromParam("1990-91")).toBeNull();
    expect(taxYearFromParam(null)).toBeNull();
  });
});

describe("the bill due date", () => {
  it("is 31 January after the tax year ends", () => {
    expect(selfAssessmentBillDueDate("2025/26")).toBe("2027-01-31");
  });
});
