import { describe, expect, it } from "vite-plus/test";
import {
  calculatedInterestOffers,
  linkableAccountsFor,
  linkFits,
  rateDatesOnlyMortgages,
} from "./linked-tax-accounts.js";
import type { TaxAccount } from "./linked-tax-accounts.js";
import type { TaxRecord } from "./tax-calculator.js";

const flat: TaxAccount = {
  id: "p1",
  name: "Flat 2",
  type: "Property",
  accountSubtype: "rental",
  ownership: "joint",
  sharePercent: 50,
  balance: 230_000,
};
const home: TaxAccount = { id: "h1", name: "Home", type: "Property", accountSubtype: "home" };
const btl: TaxAccount = {
  id: "m1",
  name: "Flat 2 mortgage",
  type: "Mortgage",
  accountSubtype: null,
  linkedAccountId: "p1",
  interestRate: 4.5,
  balance: -150_000,
  details: Array.from({ length: 13 }, (_, i) => ({
    year: i < 9 ? 2026 : 2027,
    month: ((i + 3) % 12) + 1,
    value: -150_000,
  })),
};
const homeLoan: TaxAccount = {
  id: "m2",
  name: "Home mortgage",
  type: "Mortgage",
  accountSubtype: "residential_mortgage",
  interestRate: 4,
  details: [{ year: 2026, month: 4, value: -100_000 }],
};
const saver: TaxAccount = {
  id: "s1",
  name: "Easy access",
  type: "Saving",
  ownership: "joint",
  sharePercent: 50,
  interestRate: 4,
  details: [{ year: 2026, month: 4, value: 40_000 }],
};
const isa: TaxAccount = {
  id: "s2",
  name: "Cash ISA",
  type: "Saving",
  interestRate: 4.2,
  details: [{ year: 2026, month: 4, value: 10_000 }],
};
const shares: TaxAccount = { id: "i1", name: "Shares", type: "Investment" };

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

const accounts = [flat, home, btl, homeLoan, saver, isa, shares];

describe("linkableAccountsFor", () => {
  it("offers rental properties and every mortgage for rental records", () => {
    expect(linkableAccountsFor("rental", accounts).map((a) => a.id)).toEqual(["p1", "m1", "m2"]);
  });
  it("offers savings and investment accounts for savings records", () => {
    expect(linkableAccountsFor("savings", accounts).map((a) => a.id)).toEqual(["s1", "s2", "i1"]);
  });
  it("offers nothing for self-employed and PAYE records", () => {
    expect(linkableAccountsFor("self-employed", accounts)).toEqual([]);
    expect(linkableAccountsFor("paye", accounts)).toEqual([]);
  });
  it("says whether a link still fits a source", () => {
    expect(linkFits("rental", "p1", accounts)).toBe(true);
    expect(linkFits("savings", "p1", accounts)).toBe(false);
    expect(linkFits("savings", null, accounts)).toBe(false);
  });
});

describe("calculatedInterestOffers", () => {
  it("still estimates a mortgage closed since, marked as closed", () => {
    const [offer] = calculatedInterestOffers({
      accounts: [flat, { ...btl, closedOn: "2026-12-22" }],
      records: [],
      taxYear: "2026/27",
    });
    // 562.50 a month x 12.
    expect(offer).toMatchObject({ accountId: "m1", amount: 6750, closed: true });
  });

  it("offers interest for a buy-to-let mortgage with a rate and history", () => {
    // 150,000 held all year at 4.5%: 150,000 x 4.5% / 12 = 562.50 a month, x 12 = 6,750.00.
    const offers = calculatedInterestOffers({
      accounts: [flat, btl],
      records: [],
      taxYear: "2026/27",
    });
    expect(offers).toEqual([
      {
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
      },
    ]);
  });

  it("works out the interest with the mortgage's rate periods and carries them and its version", () => {
    // 150,000 all year: April to September at 2% (6 x 150,000 x 2% / 12 = 6 x 250 = 1,500),
    // October to March at the account's 4.5% (6 x 562.50 = 3,375). Total 4,875.
    const periods = [{ startDate: "2024-10-01", endDate: "2026-09-30", ratePct: 2 }];
    const offers = calculatedInterestOffers({
      accounts: [flat, { ...btl, ratePeriods: periods, updatedAt: "2026-12-01T10:00:00.000Z" }],
      records: [],
      taxYear: "2026/27",
    });
    expect(offers).toEqual([
      {
        kind: "mortgage_interest",
        accountId: "m1",
        accountName: "Flat 2 mortgage",
        ratePct: 4.5,
        amount: 4875,
        sharePercent: 100,
        ratePeriods: periods,
        usesRatePeriods: true,
        usesAccountRate: true,
        accountRatePct: 4.5,
        accountVersion: "2026-12-01T10:00:00.000Z",
      },
    ]);
  });

  it("leaves out a mortgage already given an interest record linked to it in the year", () => {
    const records = [record({ accountId: "m1" })];
    expect(
      calculatedInterestOffers({ accounts: [flat, btl], records, taxYear: "2026/27" }),
    ).toEqual([]);
  });

  it("still offers it when the interest record is unlinked or in another year", () => {
    const records = [
      record({ accountId: null }),
      record({ accountId: "m1", date: "2025-04-06", endDate: "2026-04-05" }),
    ];
    expect(
      calculatedInterestOffers({ accounts: [flat, btl], records, taxYear: "2026/27" }),
    ).toHaveLength(1);
  });

  it("never offers a home mortgage, an ISA or an account with no rate or history", () => {
    const noRate = { ...btl, id: "m3", interestRate: null };
    const noHistory = { ...btl, id: "m4", details: [] };
    expect(
      calculatedInterestOffers({
        accounts: [flat, homeLoan, isa, noRate, noHistory, shares],
        records: [],
        taxYear: "2026/27",
      }),
    ).toEqual([]);
  });

  it("offers savings interest at the person's share for a taxable savings account", () => {
    // 40,000 at 4% AER, held all year from April 2026, half share. The monthly rate compounding
    // to 4% is 1.04^(1/12) - 1 = 0.00327374; 40,000 x 0.00327374 x 12 = 1,571.40; half = 785.70.
    const offers = calculatedInterestOffers({ accounts: [saver], records: [], taxYear: "2026/27" });
    expect(offers).toEqual([
      {
        kind: "savings_interest",
        accountId: "s1",
        accountName: "Easy access",
        ratePct: 4,
        amount: 785.7,
        sharePercent: 50,
        ratePeriods: [],
        usesRatePeriods: false,
        usesAccountRate: true,
        accountRatePct: 4,
        accountVersion: null,
      },
    ]);
  });

  it("never offers a child's savings interest as the person's own, though a record can link to it", () => {
    const childs = { ...saver, childMoney: true };
    expect(
      calculatedInterestOffers({ accounts: [childs], records: [], taxYear: "2026/27" }),
    ).toEqual([]);
    expect(linkFits("savings", childs.id, [childs])).toBe(true);
  });

  it("leaves out savings already given an interest record linked to the account", () => {
    const records = [
      record({ accountId: "s1", source: "savings", type: "income", category: "savings_interest" }),
    ];
    expect(calculatedInterestOffers({ accounts: [saver], records, taxYear: "2026/27" })).toEqual(
      [],
    );
  });
});

describe("rateDatesOnlyMortgages", () => {
  it("lists each buy-to-let mortgage with no estimate card, and why", () => {
    // m1 has an interest record linked this year; m3 has no rate, so no estimate; m5 has an
    // estimate card, so it is left out (its card has the button). The home mortgage never counts.
    const noRate = { ...btl, id: "m3", name: "Flat 3 mortgage", interestRate: null };
    const offered = { ...btl, id: "m5", name: "Flat 5 mortgage" };
    const rows = rateDatesOnlyMortgages({
      accounts: [flat, btl, noRate, offered, homeLoan],
      records: [record({ accountId: "m1" })],
      taxYear: "2026/27",
    });
    expect(rows).toEqual([
      {
        accountId: "m1",
        accountName: "Flat 2 mortgage",
        accountRatePct: 4.5,
        ratePeriods: [],
        accountVersion: null,
        reason: "recorded",
      },
      {
        accountId: "m3",
        accountName: "Flat 3 mortgage",
        accountRatePct: null,
        ratePeriods: [],
        accountVersion: null,
        reason: "noEstimate",
      },
    ]);
  });

  it("offers a card, not a row, once dated rates cover a mortgage with no rate of its own", () => {
    // No account rate, but one period covers every counted day (April 2026 to March 2027):
    // 150,000 x 3% / 12 x 12 = 4,500, so it gets an estimate card and leaves this list.
    const covered = {
      ...btl,
      interestRate: null,
      ratePeriods: [{ startDate: "2026-04-01", endDate: "2027-03-31", ratePct: 3 }],
    };
    expect(
      rateDatesOnlyMortgages({ accounts: [flat, covered], records: [], taxYear: "2026/27" }),
    ).toEqual([]);
    expect(
      calculatedInterestOffers({ accounts: [flat, covered], records: [], taxYear: "2026/27" })[0],
    ).toMatchObject({ amount: 4500, accountRatePct: null, usesAccountRate: false });
  });
});
