import type { TaxRecord } from "@flump/finance-engine";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import type { TaxAccount } from "~/features/tax/linkedAccounts";

/**
 * A Self Assessment source page's year, totals, record count, allowance comparison and notice as
 * web works them out today, pinned before they move into the engine (E12 S13 PR 2, the S5 method).
 * After the move only import lines may change, never an expected value.
 *
 * Every case runs on 3 December 2026: the current tax year is 2026/27.
 */

let mockSource = "self-employed";
let mockRecords: Array<TaxRecord> = [];
/** The saved profile fields the page reads. */
interface Profile {
  annualSalary: number | null;
  employmentType: string;
  taxRegion: string;
  enabledPages?: Array<string>;
}

let mockProfile: Profile | null = null;
let mockAccounts: Array<TaxAccount> = [];
let mockSearch = "";

vi.mock("react-router", () => ({
  Link: ({ children, to, className }: { children: ReactNode; to: string; className?: string }) => (
    <a className={className} href={to}>
      {children}
    </a>
  ),
  useInRouterContext: () => false,
  useSearchParams: () => [new URLSearchParams(mockSearch), vi.fn()],
  useLoaderData: () => ({
    source: mockSource,
    records: mockRecords,
    userProfile: mockProfile,
    accounts: mockAccounts,
  }),
  useFetcher: () => ({ submit: vi.fn(), state: "idle", data: null }),
}));

import TaxSourceContainer from "./TaxSourceContainer";

const rec = (over: Partial<TaxRecord>): TaxRecord => ({
  id: "x",
  userId: "user-1",
  name: "Record",
  source: "self-employed",
  type: "income",
  category: "self_employed_income",
  amount: 100,
  frequency: "monthly",
  date: "2026-04-06",
  endDate: null,
  notes: null,
  receiptFilename: null,
  receiptMimeType: null,
  receiptData: null,
  createdAt: "2026-04-06T00:00:00Z",
  updatedAt: "2026-04-06T00:00:00Z",
  ...over,
});

const EMPLOYED: Profile = {
  annualSalary: 40_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
};

const RECORDS: Array<TaxRecord> = [
  rec({ id: "s1", amount: 900 }),
  rec({ id: "s2", type: "expense", category: "office_costs", amount: 10 }),
  rec({ id: "r1", source: "rental", category: "rental_income", amount: 1000 }),
  rec({
    id: "r2",
    source: "rental",
    type: "expense",
    category: "mortgage_interest",
    amount: 300,
  }),
  rec({
    id: "r3",
    source: "rental",
    type: "expense",
    category: "rent_rates_insurance",
    amount: 50,
  }),
  rec({ id: "p1", amount: 500, date: "2025-04-06", endDate: "2026-04-05" }),
];

const flat = (id: string, sharePercent: number) => ({
  id,
  name: `Flat ${id}`,
  type: "Property",
  accountSubtype: "rental",
  ownership: "joint",
  sharePercent,
});

const show = (
  source: string,
  { records = RECORDS, profile = EMPLOYED, accounts = [flat("a", 50)], search = "" } = {},
) => {
  mockSource = source;
  mockRecords = records;
  mockProfile = { enabledPages: ["tax"], ...profile };
  mockAccounts = accounts;
  mockSearch = search;
  return render(<TaxSourceContainer />);
};

/** The year control, the two KPI cards, the records drawer and the comparison and notice text. */
const read = (c: HTMLElement) => {
  const select = screen.getByLabelText<HTMLSelectElement>("Tax year");
  return {
    years: [...select.options].map((o) => o.value),
    year: select.value,
    kpis: [...c.querySelectorAll("[data-kpi-card]")].map((k) => k.textContent),
    records: screen.queryByRole("button", { name: /records for/ })?.textContent ?? null,
    comparison:
      [...c.querySelectorAll("h2, h3")]
        .find((h) => /allowance/i.test(h.textContent ?? ""))
        ?.closest("section")?.textContent ?? null,
    notice: screen.queryByRole("note")?.textContent ?? null,
  };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-03T12:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("source page characterisation", () => {
  test("self-employed, the current year", () => {
    const { container } = show("self-employed");
    expect(read(container)).toEqual({
      years: ["2025/26", "2026/27"],
      year: "2026/27",
      kpis: ["Income£10,800This tax year", "Expenses£120This tax year"],
      records: "Self-employed records for 2026/272 records",
      comparison:
        "Expenses and the trading allowanceYou can deduct the expenses you have recorded or the trading allowance, not both.Expenses you have recorded£120Trading allowance£1,000The trading allowance is larger than the expenses you have recorded. Your Self Assessment estimate compares the two deductions and uses the trading allowance, which is larger.The allowance replaces your expenses. It is not added to them.Who cannot use the trading allowanceTax-free allowances on property and trading income on GOV.UK (opens in a new tab)",
      notice:
        "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them. Guidance, not advice. Flump works from the figures you enter and shows estimates, which can differ from what happens in practice. It is not financial, tax, investment or debt advice.",
    });
  });

  test("self-employed, the earlier year from its param", () => {
    const { container } = show("self-employed", { search: "year=2025-26" });
    expect(read(container)).toEqual({
      years: ["2025/26", "2026/27"],
      year: "2025/26",
      kpis: ["Income£6,000This tax year", "ExpensesNo expenses recordedThis tax year"],
      records: "Self-employed records for 2025/261 record",
      comparison:
        "Expenses and the trading allowanceYou can deduct the expenses you have recorded or the trading allowance, not both.Expenses you have recorded£0Trading allowance£1,000The trading allowance is larger than the expenses you have recorded. Your Self Assessment estimate compares the two deductions and uses the trading allowance, which is larger.The allowance replaces your expenses. It is not added to them.Who cannot use the trading allowanceTax-free allowances on property and trading income on GOV.UK (opens in a new tab)",
      notice:
        "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them. Guidance, not advice. Flump works from the figures you enter and shows estimates, which can differ from what happens in practice. It is not financial, tax, investment or debt advice.",
    });
  });

  test("rental at a 50% share", () => {
    const { container } = show("rental");
    expect(read(container)).toEqual({
      years: ["2025/26", "2026/27"],
      year: "2026/27",
      kpis: [
        "Income£12,000Whole property, this tax year",
        "Expenses£4,200Whole property, this tax year",
      ],
      records: "Rental property records for 2026/273 records",
      comparison:
        "Expenses and the property allowanceYou can deduct the expenses you have recorded or the property allowance, not both.Expenses you have recorded£300Property allowance£1,000These figures are your 50% share of the property.The property allowance is larger than the expenses you have recorded. Your Self Assessment estimate compares the total tax each way and uses the expenses you have recorded, which gives the lower total.The allowance replaces your expenses. It is not added to them.Mortgage interest is not in these expenses. It gets its own tax reduction, which cannot be used with the allowance.Who cannot use the property allowanceTax-free allowances on property and trading income on GOV.UK (opens in a new tab)",
      notice:
        "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them. Guidance, not advice. Flump works from the figures you enter and shows estimates, which can differ from what happens in practice. It is not financial, tax, investment or debt advice.",
    });
  });

  test("rental, shares differ, one record linked", () => {
    const { container } = show("rental", {
      records: [
        ...RECORDS,
        rec({
          id: "r4",
          source: "rental",
          category: "rental_income",
          amount: 400,
          accountId: "b",
        }),
      ],
      accounts: [flat("a", 50), flat("b", 25)],
    });
    expect(read(container)).toEqual({
      years: ["2025/26", "2026/27"],
      year: "2026/27",
      kpis: [
        "Income£16,800Whole property, this tax year",
        "Expenses£4,200Whole property, this tax year",
      ],
      records: "Rental property records for 2026/274 records",
      comparison:
        "Expenses and the property allowanceYou can deduct the expenses you have recorded or the property allowance, not both.Expenses you have recorded£600Property allowance£1,000The property allowance is larger than the expenses you have recorded. Your Self Assessment estimate compares the total tax each way and uses the expenses you have recorded, which gives the lower total.The allowance replaces your expenses. It is not added to them.Mortgage interest is not in these expenses. It gets its own tax reduction, which cannot be used with the allowance.Who cannot use the property allowanceTax-free allowances on property and trading income on GOV.UK (opens in a new tab)",
      notice:
        "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them. Your rental properties have different shares. Link each rental record to its property so the right share is used. Guidance, not advice. Flump works from the figures you enter and shows estimates, which can differ from what happens in practice. It is not financial, tax, investment or debt advice.",
    });
  });

  test("rental for a self-employed person with no trading record: the fallback ledger", () => {
    const { container } = show("rental", {
      records: RECORDS.filter((r) => r.source === "rental"),
      profile: { ...EMPLOYED, employmentType: "self-employed" },
    });
    expect(read(container)).toEqual({
      years: ["2026/27"],
      year: "2026/27",
      kpis: [
        "Income£12,000Whole property, this tax year",
        "Expenses£4,200Whole property, this tax year",
      ],
      records: "Rental property records for 2026/273 records",
      comparison:
        "Expenses and the property allowanceYou can deduct the expenses you have recorded or the property allowance, not both.Expenses you have recorded£300Property allowance£1,000These figures are your 50% share of the property.The property allowance is larger than the expenses you have recorded.Add your self-employed income for this tax year to see an estimated tax bill. Add self-employed incomeThe allowance replaces your expenses. It is not added to them.Mortgage interest is not in these expenses. It gets its own tax reduction, which cannot be used with the allowance.Who cannot use the property allowanceTax-free allowances on property and trading income on GOV.UK (opens in a new tab)",
      notice: null,
    });
  });

  test("an employee with no salary: the fallback ledger and the salary prompt", () => {
    const { container } = show("self-employed", {
      profile: { ...EMPLOYED, annualSalary: null },
    });
    expect(read(container)).toEqual({
      years: ["2025/26", "2026/27"],
      year: "2026/27",
      kpis: ["Income£10,800This tax year", "Expenses£120This tax year"],
      records: "Self-employed records for 2026/272 records",
      comparison:
        "Expenses and the trading allowanceYou can deduct the expenses you have recorded or the trading allowance, not both.Expenses you have recorded£120Trading allowance£1,000The trading allowance is larger than the expenses you have recorded.Add your salary to see an estimated tax bill. It decides the tax band your other income falls in. Add salaryThe allowance replaces your expenses. It is not added to them.Who cannot use the trading allowanceTax-free allowances on property and trading income on GOV.UK (opens in a new tab)",
      notice: null,
    });
  });

  test("a Scottish taxpayer in 2027/28: the refusal, with totals under the other UK bands", () => {
    const { container } = show("rental", {
      records: [
        ...RECORDS,
        rec({
          id: "r27",
          source: "rental",
          category: "rental_income",
          amount: 1200,
          date: "2027-04-06",
        }),
        rec({
          id: "r27e",
          source: "rental",
          type: "expense",
          category: "rent_rates_insurance",
          amount: 100,
          date: "2027-04-06",
        }),
      ],
      profile: { ...EMPLOYED, taxRegion: "SCOTLAND" },
      search: "year=2027-28",
    });
    expect(read(container)).toEqual({
      years: ["2025/26", "2026/27", "2027/28"],
      year: "2027/28",
      kpis: [
        "Income£26,400Whole property, this tax year",
        "Expenses£5,400Whole property, this tax year",
      ],
      records: "Rental property records for 2027/285 records",
      comparison:
        "Expenses and the property allowanceYou can deduct the expenses you have recorded or the property allowance, not both.Expenses you have recorded£900Property allowance£1,000These figures are your 50% share of the property.The property allowance is larger than the expenses you have recorded.Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.The allowance replaces your expenses. It is not added to them.Mortgage interest is not in these expenses. It gets its own tax reduction, which cannot be used with the allowance.Who cannot use the property allowanceTax-free allowances on property and trading income on GOV.UK (opens in a new tab)",
      notice: null,
    });
  });

  test("savings with no records: no strip, no comparison", () => {
    const { container } = show("savings");
    expect(read(container)).toEqual({
      years: ["2025/26", "2026/27"],
      year: "2026/27",
      kpis: [],
      records: null,
      comparison: null,
      notice: null,
    });
  });
});
