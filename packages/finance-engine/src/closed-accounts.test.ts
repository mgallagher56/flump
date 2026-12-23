import { describe, expect, it } from "vite-plus/test";
import { anonymiseContextPackInput, buildFlumpAiContextPack } from "./ai-context-pack.js";
import { buildCheckInRows, buildCheckInSteps, buildCheckInSummary } from "./check-in.js";
import {
  closedMonthOf,
  isClosedAccount,
  splitClosedAccounts,
  withClosedAccounts,
} from "./closed-accounts.js";
import { DEFAULT_NET_WORTH_BASIS } from "./net-worth-basis.js";
import { loadFinancialPicture } from "./picture/load.js";
import type { RawAccount } from "./portfolio.js";
import { DEFAULT_FINANCIAL_BASELINE } from "./profile.js";
import { selectNetWorthSeries } from "./snapshots.js";
import type { TaxRecord } from "./tax-calculator.js";

const basis = DEFAULT_NET_WORTH_BASIS;

// A current account still open, and a saver closed on 22 December 2026 with £500 in it until then.
const OPEN: RawAccount = { id: "cur", name: "Everyday", type: "Current", balance: 2000 };
const CLOSED: RawAccount = {
  id: "old",
  name: "Old saver",
  type: "Saving",
  balance: 0,
  closedOn: "2026-12-22",
};
const row = (accountId: string, year: number, month: number, value: number) => ({
  accountId,
  year,
  month,
  value,
  source: "manual",
});
const HISTORY = [
  row("cur", 2026, 10, 1000),
  row("old", 2026, 10, 400),
  row("cur", 2026, 11, 1500),
  row("old", 2026, 11, 500),
  row("cur", 2026, 12, 2000),
  row("old", 2026, 12, 0),
  row("cur", 2027, 1, 2100),
];

const netWorths = (accounts: Array<RawAccount>, rows: typeof HISTORY) =>
  selectNetWorthSeries(
    accounts,
    rows.map((r) => ({
      accountId: String(r.accountId),
      year: Number(r.year),
      month: Number(r.month),
      value: Number(r.value),
    })),
    basis,
  ).map((p) => [p.month, p.netWorth, p.accounts.map((a) => a.accountId)]);

const idsIn = (month: string) =>
  buildCheckInRows([OPEN, CLOSED], HISTORY, month, "2027-01", basis).map((r) => r.accountId);

describe("isClosedAccount and closedMonthOf", () => {
  it("reads an account with a closing day as closed, and any other as open", () => {
    expect([CLOSED, OPEN, { closedOn: null }, { closedOn: "" }].map(isClosedAccount)).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect([CLOSED, OPEN, { closedOn: null }].map(closedMonthOf)).toEqual(["2026-12", null, null]);
  });
});

describe("splitClosedAccounts", () => {
  it("keeps the order on each side, and unlinks an open mortgage from a closed property only", () => {
    const flat = { id: "flat", closedOn: "2026-12-01", linkedAccountId: null };
    const house = { id: "house", closedOn: null, linkedAccountId: null };
    const loan = { id: "loan", closedOn: null, linkedAccountId: "flat" };
    const other = { id: "other", closedOn: null, linkedAccountId: "house" };
    const oldLoan = { id: "oldLoan", closedOn: "2026-12-01", linkedAccountId: "flat" };
    expect(splitClosedAccounts([loan, flat, other, oldLoan, house])).toEqual({
      open: [{ ...loan, linkedAccountId: null }, other, house],
      closed: [flat, oldLoan],
    });
    // The saved row itself is not changed.
    expect(loan.linkedAccountId).toBe("flat");
  });

  it("gives every account back when none is closed", () => {
    expect(splitClosedAccounts([OPEN])).toEqual({ open: [OPEN], closed: [] });
  });
});

describe("withClosedAccounts", () => {
  it("gives the open ones then the closed, and nothing for a list not given", () => {
    expect(withClosedAccounts({ accounts: [OPEN], closedAccounts: [CLOSED] })).toEqual([
      OPEN,
      CLOSED,
    ]);
    expect(withClosedAccounts({ accounts: null })).toEqual([]);
  });
});

describe("the net worth series with a closed account", () => {
  it("counts it in the months before it closed, at £0 in that month, and in none after", () => {
    // Oct 1,000 + 400; Nov 1,500 + 500; Dec 2,000 + 0; Jan 2,100 alone.
    expect(netWorths([OPEN, CLOSED], HISTORY)).toEqual([
      ["2026-10", 1400, ["cur", "old"]],
      ["2026-11", 2000, ["cur", "old"]],
      ["2026-12", 2000, ["cur", "old"]],
      ["2027-01", 2100, ["cur"]],
    ]);
  });

  it("carries no balance past the closing month when its £0 row is missing or was changed", () => {
    const without = HISTORY.filter((r) => !(r.accountId === "old" && r.month === 12));
    const stale = [...without, row("old", 2026, 12, 500), row("old", 2027, 1, 500)];
    for (const rows of [without, stale]) {
      expect(netWorths([OPEN, CLOSED], rows).slice(2)).toEqual([
        ["2026-12", 2000, ["cur", "old"]],
        ["2027-01", 2100, ["cur"]],
      ]);
    }
  });
});

describe("the check-in with a closed account", () => {
  it("offers its rows in the months before it closed, not the closing month or later", () => {
    expect(idsIn("2026-11")).toEqual(["cur", "old"]);
    expect(idsIn("2026-12")).toEqual(["cur"]);
    expect(idsIn("2027-01")).toEqual(["cur"]);
  });

  it("asks about open accounts only", () => {
    expect(
      buildCheckInSteps([OPEN, CLOSED], HISTORY, "2026-12").map((step) => step.accountId),
    ).toEqual(["cur"]);
  });

  it("compares the month it closed in with the month before, when it still held money", () => {
    // December 2,000 against November 1,500 + 500: no change. Without the closed account it
    // would read as £500 more.
    const accounts = [OPEN, CLOSED];
    const steps = buildCheckInSteps(accounts, HISTORY, "2026-12");
    expect(buildCheckInSummary(steps, {}, accounts, HISTORY, "2026-12", basis)).toMatchObject({
      netWorth: 2000,
      change: 0,
    });
  });
});

describe("closed accounts in the financial picture and the AI context pack", () => {
  it("splits them from the rows every figure of today reads", async () => {
    const loaded = await loadFinancialPicture(
      {
        profile: async () => ({}),
        accounts: async () => [CLOSED, OPEN],
        accountDetails: async () => HISTORY,
        budgetEntries: async () => [],
        taxRecords: async () => [],
      },
      { asOf: new Date("2027-01-15T12:00:00Z") },
    );
    expect(loaded.rows.accounts).toEqual([OPEN]);
    expect(loaded.rows.closedAccounts).toEqual([CLOSED]);
    expect(loaded.picture.netWorth.netWorth).toBe(2000);
  });

  const packInput = {
    baseline: { ...DEFAULT_FINANCIAL_BASELINE, userId: "sample" },
    netWorthBasis: { ...basis },
    accounts: [OPEN],
    closedAccounts: [CLOSED],
    accountDetails: HISTORY,
    budgetEntries: [],
    taxRecords: [],
  };

  it("lists the open ones only, and counts the closed ones in past months", () => {
    const pack = buildFlumpAiContextPack(packInput, { asOf: new Date("2027-01-15T12:00:00Z") });
    expect(JSON.stringify(pack)).not.toContain("Old saver");
    expect(pack.portfolio.monthlyHistory.map((m) => m.netWorth)).toEqual([1400, 2000, 2000, 2100]);
  });

  it("hides a closed account's name, and numbers it after the open ones", () => {
    const input = anonymiseContextPackInput(packInput);
    expect(input.accounts?.map((a) => a.name)).toEqual(
      anonymiseContextPackInput({ ...packInput, closedAccounts: undefined }).accounts?.map(
        (a) => a.name,
      ),
    );
    expect(JSON.stringify(input.closedAccounts)).not.toContain("Old saver");
    expect(input.closedAccounts?.[0]?.closedOn).toBe("2026-12-22");
  });
});

describe("rent from a property sold since", () => {
  it("still counts at that property's share in the tax estimate", async () => {
    const rent: TaxRecord = {
      id: "rent",
      userId: "sample",
      type: "income",
      source: "rental",
      category: "rental_income",
      name: "Rent",
      amount: 20_000,
      frequency: "annual",
      date: "2026-05-01",
      endDate: null,
      notes: null,
      receiptFilename: null,
      receiptMimeType: null,
      createdAt: "2026-05-01T00:00:00Z",
      updatedAt: "2026-05-01T00:00:00Z",
      accountId: "flat",
    };
    // Held half and half. Another let property, held alone, so an unlinked record would count whole.
    const flat: RawAccount = {
      id: "flat",
      name: "Flat",
      type: "Property",
      accountSubtype: "rental",
      balance: 0,
      ownership: "joint",
      sharePercent: 50,
    };
    const house: RawAccount = { ...flat, id: "house", balance: 1, ownership: "sole" };
    const due = async (closedOn: string | null) => {
      const { picture } = await loadFinancialPicture(
        {
          profile: async () => ({ annualSalary: 30_000, employmentType: "employed" }),
          accounts: async () => [{ ...flat, closedOn }, house],
          accountDetails: async () => [],
          budgetEntries: async () => [],
          taxRecords: async () => [rent],
        },
        { asOf: new Date("2027-01-15T12:00:00Z") },
      );
      return picture.estimatedTaxDue;
    };
    const open = await due(null);
    // Half of 20,000 is 10,000, less the 1,000 property allowance, at 20%: 1,800.
    expect(open).toMatchObject({ status: "known", value: { amount: 1800 } });
    expect(await due("2026-12-22")).toEqual(open);
  });
});

const pictureOf = async (accounts: Array<RawAccount>, country = "GB") =>
  (
    await loadFinancialPicture(
      {
        profile: async () => ({ country }),
        accounts: async () => accounts,
        accountDetails: async () => [],
        budgetEntries: async () => [],
        taxRecords: async () => [],
      },
      { asOf: new Date("2026-12-22T12:00:00Z") },
    )
  ).picture;

describe("the ISA allowance after closing an ISA", () => {
  const isa: RawAccount = {
    id: "isa",
    name: "Cash ISA",
    type: "Saving",
    balance: 1000,
    monthlyContribution: 100,
  };
  const oldIsa: RawAccount = { ...isa, id: "old", balance: 0, closedOn: "2026-11-02" };
  it("is not known this tax year, and an estimate without one closed", async () => {
    // £100 a month for the 9 months started since 6 April.
    expect(await pictureOf([isa])).toMatchObject({
      isaAllowanceUsed: 900,
      isaClosedThisTaxYear: false,
    });
    expect(await pictureOf([isa, oldIsa])).toMatchObject({
      isaAllowanceUsed: null,
      isaClosedThisTaxYear: true,
    });
    expect((await pictureOf([isa, oldIsa], "IE")).isaClosedThisTaxYear).toBe(false);
  });
});
