import { describe, expect, it } from "vite-plus/test";
import {
  closedAdultIsaThisTaxYear,
  estimateIsaUsed,
  isAdultIsaAccount,
  isaAllowanceFor,
  monthsIntoTaxYear,
  selectIsaAllowanceDetails,
  selectIsaAllowanceUsed,
} from "./isa-allowance-used.js";

describe("isAdultIsaAccount", () => {
  it("counts adult ISAs, including Lifetime ISAs", () => {
    expect(isAdultIsaAccount("Stocks and Shares ISA")).toBe(true);
    expect(isAdultIsaAccount("Cash ISA")).toBe(true);
    expect(isAdultIsaAccount("Lifetime ISA")).toBe(true);
    expect(isAdultIsaAccount("My LISA")).toBe(true);
  });

  it("leaves out Junior ISAs and names that only contain the letters", () => {
    expect(isAdultIsaAccount("Junior ISA")).toBe(false);
    expect(isAdultIsaAccount("Kids JISA")).toBe(false);
    expect(isAdultIsaAccount("Easy access saver")).toBe(false);
    expect(isAdultIsaAccount("Crisalis fund")).toBe(false);
  });

  it("lets a chosen subtype decide over the name", () => {
    expect(isAdultIsaAccount({ name: "Rainy day", accountSubtype: "cash_isa" })).toBe(true);
    expect(isAdultIsaAccount({ name: "Cash ISA", accountSubtype: "easy_access" })).toBe(false);
  });
});

describe("monthsIntoTaxYear", () => {
  it("counts the months of the tax year that have started", () => {
    // 6 April starts month 1; 5 April is the last day of month 12.
    expect(monthsIntoTaxYear(new Date(2026, 3, 6))).toBe(1);
    expect(monthsIntoTaxYear(new Date(2026, 3, 5))).toBe(12);
    // 14 November: months starting 6 Apr, May, Jun, Jul, Aug, Sep, Oct; 6 Nov not yet = 7, plus
    // the current one (from 6 October) is already counted, so 14 Nov is in the 8th month.
    expect(monthsIntoTaxYear(new Date(2026, 10, 14))).toBe(8);
    expect(monthsIntoTaxYear(new Date(2027, 0, 10))).toBe(10);
  });
});

describe("estimateIsaUsed and selectIsaAllowanceUsed", () => {
  const today = new Date(2026, 10, 14);

  it("is the monthly amount x months started, capped at the allowance", () => {
    // £300 x 8 months = £2,400.
    expect(estimateIsaUsed([{ name: "Cash ISA", monthlyContribution: 300 }], today)).toBe(2400);
    // £5,000 x 8 = £40,000, capped at the 2026/27 allowance of £20,000.
    expect(estimateIsaUsed([{ name: "Cash ISA", monthlyContribution: 5000 }], today)).toBe(20_000);
    // Two ISAs: (£150 + "£100") x 8 = £2,000; a non-ISA saver is left out.
    expect(
      selectIsaAllowanceUsed(
        [
          { name: "Cash ISA", monthlyContribution: 150 },
          { name: "S&S", accountSubtype: "stocks_and_shares_isa", monthlyContribution: "100" },
          { name: "Saver", monthlyContribution: 500 },
        ],
        today,
      ),
    ).toBe(2000);
  });

  it("is null when no adult ISA stores a monthly amount", () => {
    expect(estimateIsaUsed([{ name: "Junior ISA", monthlyContribution: 300 }], today)).toBeNull();
    expect(estimateIsaUsed([{ name: "Saver", monthlyContribution: 300 }], today)).toBeNull();
    expect(estimateIsaUsed([{ name: "Cash ISA", monthlyContribution: null }], today)).toBeNull();
  });

  it("takes the allowance from the engine's tax year rules", () => {
    // gov.uk: the adult ISA allowance is £20,000 a year.
    expect(isaAllowanceFor(today)).toBe(20_000);
  });
});

describe("ISA allowance edges", () => {
  it("leaves out a Junior ISA written with more than one space", () => {
    expect(isAdultIsaAccount("Junior  ISA")).toBe(false);
  });

  it("starts a new month on the 6th, not the 7th", () => {
    // 5 November: months starting 6 April to 6 October have begun, so 7.
    expect(monthsIntoTaxYear(new Date(2026, 10, 5))).toBe(7);
    // 6 November: the 8th month starts that day.
    expect(monthsIntoTaxYear(new Date(2026, 10, 6))).toBe(8);
  });

  it("with no saving, a date before the earliest supported year still gives a working", () => {
    // June 2019 is in 2019/20, which has no rules: nothing is capped, so the allowance is not named.
    const details = selectIsaAllowanceDetails([{ name: "Cash ISA" }], new Date(2019, 5, 1));
    expect(details.used).toBeNull();
    expect(details.working).toMatchObject({
      kind: "formula",
      sentence:
        "No regular monthly saving is set on your adult ISA accounts, so nothing is counted against the annual allowance.",
      total: 0,
    });
  });

  it("with a saving, a date before the earliest supported year still throws", () => {
    expect(() =>
      selectIsaAllowanceDetails(
        [{ name: "Cash ISA", monthlyContribution: 100 }],
        new Date(2019, 5, 1),
      ),
    ).toThrow(/Unsupported UK tax year/);
  });
});

const closed = (closedOn: string | null, name = "Cash ISA") => [{ name, closedOn }];

describe("closedAdultIsaThisTaxYear", () => {
  it("counts from 6 April of the tax year the date is in", () => {
    const december = new Date(2026, 11, 22);
    expect(closedAdultIsaThisTaxYear(closed("2026-04-05"), december)).toBe(false);
    expect(closedAdultIsaThisTaxYear(closed("2026-04-06"), december)).toBe(true);
    // 5 April is still the year before; 6 April starts the next.
    expect(closedAdultIsaThisTaxYear(closed("2026-12-22"), new Date(2027, 3, 5))).toBe(true);
    expect(closedAdultIsaThisTaxYear(closed("2026-12-22"), new Date(2027, 3, 6))).toBe(false);
    // January to March belong to the year that began the April before.
    expect(closedAdultIsaThisTaxYear(closed("2026-04-06"), new Date(2027, 2, 31))).toBe(true);
    expect(closedAdultIsaThisTaxYear(closed("2026-05-01"), new Date(2026, 4, 1))).toBe(true);
  });

  it("ignores an open account, a Junior ISA and an account that is no ISA", () => {
    const today = new Date(2026, 11, 22);
    expect(closedAdultIsaThisTaxYear(closed(null), today)).toBe(false);
    expect(closedAdultIsaThisTaxYear(closed("2026-12-01", "Junior ISA"), today)).toBe(false);
    expect(closedAdultIsaThisTaxYear(closed("2026-12-01", "Holiday saver"), today)).toBe(false);
  });
});
