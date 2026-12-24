import type { TaxRecord } from "@flump/finance-engine";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import type { TaxAccount } from "~/features/tax/linkedAccounts";

/**
 * The Self Assessment page's years, estimate, strip, sources, workings, payment dates and rental
 * share notice as web works them out today, pinned before they move into the engine (E12 S13 PR 2,
 * the S5 method). Written and run against web's own code first; after the move only import lines
 * may change, never an expected value. Each case renders the page from loader data, so what is
 * pinned is what the page shows.
 *
 * Every case runs on 3 December 2026: the current tax year is 2026/27 (England, Wales and Northern
 * Ireland rates unless a case says Scotland).
 */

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
    <a href={to} className={className}>
      {children}
    </a>
  ),
  useInRouterContext: () => false,
  useSearchParams: () => [new URLSearchParams(mockSearch), vi.fn()],
  useRevalidator: () => ({ revalidate: vi.fn(), state: "idle" }),
  useLoaderData: () => ({
    records: mockRecords,
    userProfile: mockProfile,
    accounts: mockAccounts,
  }),
  useFetcher: () => ({ submit: vi.fn(), state: "idle", data: null }),
}));

vi.mock("~/hooks/useUserProfile", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/hooks/useUserProfile")>()),
  // The section intro is seen: this file pins the page, not its first visit.
  useUserProfile: () => ({
    profile: { enabledPages: ["tax"], introsSeen: ["tax"] },
    updateProfile: vi.fn(async () => {}),
  }),
}));

import TaxContainer from "./TaxContainer";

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
  annualSalary: 60_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
};

/** Self-employed, rent with mortgage interest, savings interest and a dividend in 2026/27. */
const MIXED: Array<TaxRecord> = [
  rec({ id: "se-in", amount: 3500 }),
  rec({
    id: "se-out",
    type: "expense",
    category: "office_costs",
    amount: 1200,
    frequency: "one-off",
    date: "2026-06-02",
  }),
  rec({
    id: "rent",
    source: "rental",
    category: "rental_income",
    amount: 1150,
  }),
  rec({
    id: "interest",
    source: "rental",
    type: "expense",
    category: "mortgage_interest",
    amount: "545.00",
  }),
  rec({
    id: "sav",
    source: "savings",
    category: "savings_interest",
    amount: 80,
  }),
  rec({
    id: "div",
    source: "savings",
    category: "dividend_income",
    amount: 600,
    frequency: "annual",
    date: "2026-09-01",
  }),
  // An earlier supported year and a date no supported year holds.
  rec({ id: "old", amount: 2000, frequency: "one-off", date: "2024-07-01" }),
  rec({ id: "older", amount: 500, frequency: "one-off", date: "2019-05-01" }),
];

const show = (
  records: Array<TaxRecord>,
  profile: Profile = EMPLOYED,
  accounts: Array<TaxAccount> = [],
  search = "",
) => {
  mockRecords = records;
  mockProfile = { enabledPages: ["tax"], ...profile };
  mockAccounts = accounts;
  mockSearch = search;
  return render(<TaxContainer />);
};

const years = () => {
  const select = screen.getByLabelText<HTMLSelectElement>("Tax year");
  return {
    options: [...select.options].map((o) => o.value),
    selected: select.value,
  };
};

const hero = (c: HTMLElement) =>
  c.querySelector('[data-testid="hero-figure"]')?.textContent ?? null;

const strip = (c: HTMLElement) =>
  [...c.querySelectorAll('[data-kpi-card]:not([data-tone="hero"])')].map((k) => k.textContent);

const sources = (c: HTMLElement) =>
  [...c.querySelectorAll("li[data-list-row]")].map((li) => li.textContent);

/**
 * Opens "How the estimate is worked out" and reads its rows, lines and payment dates. They open in
 * a dialog, portalled out of the page, so they are read from the dialog, not the page's container.
 */
const workings = () => {
  fireEvent.click(screen.getByRole("button", { name: /How the estimate is worked out/ }));
  const c = screen.getByRole("dialog", {
    name: "How the estimate is worked out",
  });
  const dl = c.querySelector("dl");
  const card = dl?.parentElement;
  return {
    rows: [...(dl?.querySelectorAll("div") ?? [])].map((row) => [
      row.querySelector("dt")?.textContent,
      row.querySelector("dd")?.textContent,
    ]),
    lines: [...(card?.querySelectorAll(":scope > p") ?? [])].map((p) => p.textContent),
    payments:
      c.querySelector('[data-testid="payments-on-account-card"]')?.textContent?.trim() ?? null,
  };
};

const notice = () => screen.queryByRole("note")?.textContent ?? null;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-03T12:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("Self Assessment characterisation: the years", () => {
  test("every supported year up to the current one, sorted; the current year first shown", () => {
    show(MIXED);
    expect(years()).toEqual({
      options: ["2020/21", "2021/22", "2022/23", "2023/24", "2024/25", "2025/26", "2026/27"],
      selected: "2026/27",
    });
  });

  test("a ?year= param on offer opens that year", () => {
    show(MIXED, EMPLOYED, [], "year=2024-25");
    expect(years().selected).toBe("2024/25");
  });

  test("a ?year= param not on offer, or malformed, falls back to the current year", () => {
    show(MIXED, EMPLOYED, [], "year=2027-28");
    expect(years().selected).toBe("2026/27");
  });

  test("a malformed param falls back too", () => {
    show(MIXED, EMPLOYED, [], "year=2024/25");
    expect(years().selected).toBe("2026/27");
  });
});

describe("Self Assessment characterisation: an employee with every source", () => {
  test("hero, strip, source rows and notice", () => {
    const { container } = show(MIXED);
    expect(hero(container)).toBe(
      "Estimated billUnverified estimate£24,548Income Tax and National Insurance on this income",
    );
    expect(strip(container)).toEqual([
      "Income outside PAYE£57,360",
      "Income after expenses£49,620",
      "2026/27 Self Assessment bill due31 Jan 2028",
    ]);
    expect(sources(container)).toEqual([
      "Self-employed2 records£40,800a year, after expenses",
      "Rental property2 records£7,260a year, after expenses",
      "Savings and dividends2 records£1,560a year, after expenses",
    ]);
    expect(notice()).toBe(
      "Unverified estimate Rental records are counted in full. Add the property in Accounts to set your share. Guidance, not advice. About these estimates",
    );
  });

  test("workings, their lines and the payment dates", () => {
    show(MIXED);
    expect(workings()).toEqual({
      rows: [
        ["Salary through PAYE", "£60,000"],
        ["Self-employed profit", "£40,800"],
        ["Your share of rental profit, before mortgage interest", "£13,800"],
        ["Savings interest and dividends", "£1,560"],
        ["Total income", "£116,160"],
        ["Personal Allowance", "£4,490"],
        ["Taxable income", "£111,670"],
        // PAYE tax by hand on £60,000: £47,430 taxable, £7,540 + £9,730 at 40% = £11,432.
        ["Income Tax on salary", "£11,432"],
        ["Income Tax on self-employed profit", "£16,480"],
        ["Income Tax from Personal Allowance lost to savings and dividends", "£312"],
        ["National Insurance on self-employed profit (Class 4)", "£565"],
        ["Tax on rental profit", "£8,280"],
        ["Tax credit for mortgage interest (Section 24)", "-£1,308minus £1,308"],
        ["Tax on savings interest above the Personal Savings Allowance", "£184"],
        // Dividends £600 less the £500 allowance: £100 at 35.75% = £35.75, shown as £36.
        ["Dividend tax", "£36"],
        // The year's tax by hand, unrounded: Income Tax on non-savings £110,110 taxable, £7,540 +
        // £72,410 at 40% (£28,964) = £36,504; savings £184; dividends £35.75; less the £1,308
        // credit; Class 4 at its maximum, £28,230 at 2% = £564.60. £35,980.35, so £35,980.
        ["Income Tax and Class 4 National Insurance for the year", "£35,980"],
        ["Tax taken through PAYE (estimate)", "-£11,432minus £11,432"],
        ["Estimated tax bill", "£24,548"],
      ],
      lines: [
        // The lines as shown, by hand: £11,432 + £16,480 + £312 + £565 + £8,280 - £1,308 + £184
        // + £36 = £35,981, a pound over the £35,980 subtotal, so the workings say it is rounding.
        "Each amount is rounded to the nearest pound, so the tax lines add up to £35,981 rather than £35,980.",
        "Class 4 is £565, not £1,694, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes £3,016 of Class 1 at the main rate on your salary, from one job.",
        "Total income in this estimate is £116,160, in the £100,000 to £125,140 band where the Personal Allowance reduces.",
      ],
      payments:
        "Payment datesHow the bill is paidPayments on account (expected)All at onceHMRC usually asks for payments on account when the bill is £1,000 or more, so this estimate expects them.Due 31 January 2028£36,822This year's bill plus the first payment towards next yearDue 31 July 2028£12,274Second payment on accountAssumes you made no payments on account for 2026/27.",
    });
  });

  test("the earlier year from its param", () => {
    const { container } = show(MIXED, EMPLOYED, [], "year=2024-25");
    expect(hero(container)).toBe(
      "Estimated billUnverified estimate£400The estimate uses the trading allowance, which is more than the expenses you recorded.",
    );
    expect(strip(container)).toEqual([
      "Income outside PAYE£2,000",
      "Income after expensesNo expenses recordedAdd an expense",
      "2024/25 Self Assessment bill due31 Jan 2026",
    ]);
    expect(sources(container)).toEqual(["Self-employed1 record"]);
    expect(workings()).toEqual({
      rows: [
        ["Salary through PAYE", "£60,000"],
        ["Self-employed profit", "£1,000"],
        ["Your share of rental profit, before mortgage interest", "£0"],
        ["Savings interest and dividends", "£0"],
        ["Total income", "£61,000"],
        ["Personal Allowance", "£12,570"],
        ["Taxable income", "£48,430"],
        ["Income Tax on salary", "£11,432"],
        ["Income Tax on self-employed profit", "£400"],
        ["National Insurance on self-employed profit (Class 4)", "£0"],
        ["Tax on rental profit", "£0"],
        ["Tax credit for mortgage interest (Section 24)", "£0"],
        // £11,432 + £400 = £11,832.
        ["Income Tax and Class 4 National Insurance for the year", "£11,832"],
        ["Tax taken through PAYE (estimate)", "-£11,432minus £11,432"],
        ["Estimated tax bill", "£400"],
      ],
      lines: [],
      payments:
        "Payment datesHow the bill is paidPayments on accountAll at once (expected)HMRC does not usually ask for payments on account when the bill is under £1,000, so this estimate expects one payment.Due 31 January 2026£400One payment for this year's bill, with nothing towards next yearAssumes you made no payments on account for 2024/25.",
    });
  });
});

describe("Self Assessment characterisation: year by year", () => {
  test("each year's estimate from the per-year loop", () => {
    show([...MIXED, rec({ id: "y27", amount: 300, date: "2027-04-06" })]);
    fireEvent.click(screen.getByRole("button", { name: /Year by year/ }));
    const rows = [...document.querySelectorAll("table tbody tr, table thead tr")].map(
      (tr) => tr.textContent,
    );
    expect(rows).toEqual([
      "Line2024/252026/272027/28",
      "Rental property (whole property)",
      "Rental income£0£13,800£13,800",
      "Expenses, excluding interest£0£0£0",
      "Mortgage interest£0£6,540£6,540",
      "Profit after interest£0£7,260£7,260",
      "Self-employed",
      "Turnover£2,000£42,000£45,600",
      "Allowable expenses£0£1,200£0",
      "Profit£1,000£40,800£44,600",
      "Savings and investments",
      "Taxable savings interest£0£960£960",
      "Dividends£0£600£0",
      "Tax",
      "Salary through PAYE£60,000£60,000£60,000",
      "Total income£61,000£116,160£119,360",
      "Personal Allowance£12,570£4,490£2,890",
      "Tax credit for mortgage interest (Section 24)£0-£1,308minus £1,308-£1,570minus £1,570",
      "Estimated tax bill£400£24,548£27,057",
    ]);
  });
});

describe("Self Assessment characterisation: allowances, small bills and the taper", () => {
  const SMALL_TRADE = [
    rec({ id: "t1", amount: 400, frequency: "one-off", date: "2026-05-01" }),
    rec({
      id: "t2",
      type: "expense",
      category: "office_costs",
      amount: 50,
      frequency: "one-off",
      date: "2026-05-02",
    }),
  ];

  test("trading allowance used, no expenses kept, a bill under £1,000", () => {
    const { container } = show(SMALL_TRADE);
    expect(hero(container)).toBe(
      "Estimated billUnverified estimate£0The estimate uses the trading allowance, which is more than the expenses you recorded.",
    );
    expect(strip(container)).toEqual([
      "Income outside PAYE£400",
      "Income after expenses£350",
      "2026/27 Self Assessment bill due31 Jan 2028",
    ]);
    expect(workings()).toEqual({
      rows: [
        ["Salary through PAYE", "£60,000"],
        ["Self-employed profit", "£0"],
        ["Your share of rental profit, before mortgage interest", "£0"],
        ["Savings interest and dividends", "£0"],
        ["Total income", "£60,000"],
        ["Personal Allowance", "£12,570"],
        ["Taxable income", "£47,430"],
        ["Income Tax on salary", "£11,432"],
        ["Income Tax on self-employed profit", "£0"],
        ["National Insurance on self-employed profit (Class 4)", "£0"],
        ["Tax on rental profit", "£0"],
        ["Tax credit for mortgage interest (Section 24)", "£0"],
        // £11,432 alone: no other tax.
        ["Income Tax and Class 4 National Insurance for the year", "£11,432"],
        ["Tax taken through PAYE (estimate)", "-£11,432minus £11,432"],
        ["Estimated tax bill", "£0"],
      ],
      lines: [],
      payments: null,
    });
  });

  test("trading and property allowances both used", () => {
    const { container } = show([
      ...SMALL_TRADE,
      rec({
        id: "r",
        source: "rental",
        category: "rental_income",
        amount: 700,
        frequency: "one-off",
      }),
      rec({
        id: "re",
        source: "rental",
        type: "expense",
        category: "rent_rates_insurance",
        amount: 30,
        frequency: "one-off",
      }),
    ]);
    expect(hero(container)).toBe(
      "Estimated billUnverified estimate£0The estimate uses the trading and property allowances, which are more than the expenses you recorded.",
    );
    expect(sources(container)).toEqual([
      "Self-employed2 records£350a year, after expenses",
      "Rental property2 records£670a year, after expenses",
    ]);
  });

  test("no expenses recorded: the after-expenses card says so", () => {
    const { container } = show([rec({ id: "s", amount: 2000 })]);
    expect(strip(container)).toEqual([
      "Income outside PAYE£24,000",
      "Income after expensesNo expenses recordedAdd an expense",
      "2026/27 Self Assessment bill due31 Jan 2028",
    ]);
    expect(sources(container)).toEqual(["Self-employed1 record"]);
  });

  /** A £1,000 one-off of self-employed income: the trading allowance makes its profit £0. */
  const atSalary = (annualSalary: number) =>
    show([rec({ id: "s", amount: 1000, frequency: "one-off" })], {
      ...EMPLOYED,
      annualSalary,
    });

  test("the taper lines on each edge: £89,999, £90,000, £99,999, £100,000, £125,140, £125,141", () => {
    const lines = [89_999, 90_000, 99_999, 100_000, 125_140, 125_141].map((salary) => {
      const { unmount } = atSalary(salary);
      const read = workings().lines;
      unmount();
      return read;
    });
    expect(lines).toEqual([
      [],
      ["Total income in this estimate is £90,000. The Personal Allowance reduces above £100,000."],
      ["Total income in this estimate is £99,999. The Personal Allowance reduces above £100,000."],
      [
        "Total income in this estimate is £100,000, in the £100,000 to £125,140 band where the Personal Allowance reduces.",
      ],
      [
        "Total income in this estimate is £125,140, in the £100,000 to £125,140 band where the Personal Allowance reduces.",
      ],
      [],
    ]);
  });

  test("income near the taper with a bill: the approaching line and the payments", () => {
    show([rec({ id: "s", amount: 500 })], {
      ...EMPLOYED,
      annualSalary: 88_000,
    });
    expect(workings()).toEqual({
      rows: [
        ["Salary through PAYE", "£88,000"],
        ["Self-employed profit", "£5,000"],
        ["Your share of rental profit, before mortgage interest", "£0"],
        ["Savings interest and dividends", "£0"],
        ["Total income", "£93,000"],
        ["Personal Allowance", "£12,570"],
        ["Taxable income", "£80,430"],
        // PAYE tax by hand on £88,000: £75,430 taxable, £7,540 + £37,730 at 40% = £22,632.
        ["Income Tax on salary", "£22,632"],
        ["Income Tax on self-employed profit", "£2,000"],
        ["National Insurance on self-employed profit (Class 4)", "£0"],
        ["Tax on rental profit", "£0"],
        ["Tax credit for mortgage interest (Section 24)", "£0"],
        // £22,632 + £2,000 = £24,632.
        ["Income Tax and Class 4 National Insurance for the year", "£24,632"],
        ["Tax taken through PAYE (estimate)", "-£22,632minus £22,632"],
        ["Estimated tax bill", "£2,000"],
      ],
      lines: [
        "Total income in this estimate is £93,000. The Personal Allowance reduces above £100,000.",
      ],
      payments:
        "Payment datesHow the bill is paidPayments on accountAll at once (expected)HMRC does not usually ask for payments on account when more than 80% of your tax for the year is taken at source, so this estimate expects one payment.Due 31 January 2028£2,000One payment for this year's bill, with nothing towards next yearAssumes you made no payments on account for 2026/27.",
    });
  });

  test("income in the band, taper tax on savings and dividends", () => {
    const { container } = show(
      [
        rec({
          id: "sav",
          source: "savings",
          category: "savings_interest",
          amount: 500,
        }),
        rec({
          id: "div",
          source: "savings",
          category: "dividend_income",
          amount: 8000,
          frequency: "annual",
        }),
      ],
      { ...EMPLOYED, annualSalary: 110_000 },
    );
    expect(hero(container)).toBe(
      "Estimated billUnverified estimate£7,681Income Tax and National Insurance on this income",
    );
    expect(workings()).toEqual({
      rows: [
        ["Salary through PAYE", "£110,000"],
        ["Self-employed profit", "£0"],
        ["Your share of rental profit, before mortgage interest", "£0"],
        ["Savings interest and dividends", "£14,000"],
        ["Total income", "£124,000"],
        ["Personal Allowance", "£570"],
        ["Taxable income", "£123,430"],
        // PAYE tax by hand on £110,000: allowance £7,570, £102,430 taxable, £7,540 + £64,730 at 40% = £33,432.
        ["Income Tax on salary", "£33,432"],
        ["Income Tax on self-employed profit", "£0"],
        ["Income Tax from Personal Allowance lost to savings and dividends", "£2,800"],
        ["National Insurance on self-employed profit (Class 4)", "£0"],
        ["Tax on rental profit", "£0"],
        ["Tax credit for mortgage interest (Section 24)", "£0"],
        ["Tax on savings interest above the Personal Savings Allowance", "£2,200"],
        ["Dividend tax", "£2,681"],
        // £33,432 + £2,800 + £2,200 + £2,681 = £41,113.
        ["Income Tax and Class 4 National Insurance for the year", "£41,113"],
        ["Tax taken through PAYE (estimate)", "-£33,432minus £33,432"],
        ["Estimated tax bill", "£7,681"],
      ],
      lines: [
        "Total income in this estimate is £124,000, in the £100,000 to £125,140 band where the Personal Allowance reduces.",
      ],
      payments:
        "Payment datesHow the bill is paidPayments on accountAll at once (expected)HMRC does not usually ask for payments on account when more than 80% of your tax for the year is taken at source, so this estimate expects one payment.Due 31 January 2028£7,681One payment for this year's bill, with nothing towards next yearAssumes you made no payments on account for 2026/27.",
    });
  });

  test("income just past the band: no taper line", () => {
    show([rec({ id: "s", amount: 1000, frequency: "annual" })], {
      ...EMPLOYED,
      annualSalary: 124_500,
    });
    expect(workings()).toEqual({
      rows: [
        ["Salary through PAYE", "£124,500"],
        ["Self-employed profit", "£0"],
        ["Your share of rental profit, before mortgage interest", "£0"],
        ["Savings interest and dividends", "£0"],
        ["Total income", "£124,500"],
        ["Personal Allowance", "£320"],
        ["Taxable income", "£124,180"],
        // PAYE tax by hand on £124,500: allowance £320, £124,180 taxable, £7,540 + £86,480 at 40% = £42,132.
        ["Income Tax on salary", "£42,132"],
        ["Income Tax on self-employed profit", "£0"],
        ["National Insurance on self-employed profit (Class 4)", "£0"],
        ["Tax on rental profit", "£0"],
        ["Tax credit for mortgage interest (Section 24)", "£0"],
        // £42,132 alone: no other tax.
        ["Income Tax and Class 4 National Insurance for the year", "£42,132"],
        ["Tax taken through PAYE (estimate)", "-£42,132minus £42,132"],
        ["Estimated tax bill", "£0"],
      ],
      lines: [
        "Total income in this estimate is £124,500, in the £100,000 to £125,140 band where the Personal Allowance reduces.",
      ],
      payments: null,
    });
  });

  test("a self-employed person with a saved salary of 0", () => {
    const { container } = show([rec({ id: "s", amount: 4000 })], {
      annualSalary: 0,
      employmentType: "self-employed",
      taxRegion: "ENGLAND",
    });
    expect(hero(container)).toBe(
      "Estimated billUnverified estimate£8,952The estimate uses the trading allowance, which is more than the expenses you recorded.",
    );
    expect(strip(container)).toEqual([
      "Income outside PAYE£48,000",
      "Income after expensesNo expenses recordedAdd an expense",
      "2026/27 Self Assessment bill due31 Jan 2028",
    ]);
    expect(workings()).toEqual({
      rows: [
        ["Salary through PAYE", "£0"],
        ["Self-employed profit", "£47,000"],
        ["Your share of rental profit, before mortgage interest", "£0"],
        ["Savings interest and dividends", "£0"],
        ["Total income", "£47,000"],
        ["Personal Allowance", "£12,570"],
        ["Taxable income", "£34,430"],
        ["Income Tax on self-employed profit", "£6,886"],
        ["National Insurance on self-employed profit (Class 4)", "£2,066"],
        ["Tax on rental profit", "£0"],
        ["Tax credit for mortgage interest (Section 24)", "£0"],
        ["Estimated tax bill", "£8,952"],
      ],
      lines: [],
      payments:
        "Payment datesHow the bill is paidPayments on account (expected)All at onceHMRC usually asks for payments on account when the bill is £1,000 or more, so this estimate expects them.Due 31 January 2028£13,428This year's bill plus the first payment towards next yearDue 31 July 2028£4,476Second payment on accountAssumes you made no payments on account for 2026/27.",
    });
  });
});

describe("Self Assessment characterisation: rent and its shares", () => {
  const RENT = [
    rec({
      id: "rent",
      source: "rental",
      category: "rental_income",
      amount: 1500,
    }),
    rec({
      id: "mi",
      source: "rental",
      type: "expense",
      category: "mortgage_interest",
      amount: 900,
    }),
  ];
  const flatA = {
    id: "acc-a",
    name: "Flat A",
    type: "Property",
    accountSubtype: "rental",
    ownership: "joint",
    sharePercent: 50,
  };
  const flatB = {
    id: "acc-b",
    name: "Flat B",
    type: "Property",
    accountSubtype: "rental",
    ownership: "joint",
    sharePercent: 25,
  };

  test("no rental property saved: counted in full, the notice says so", () => {
    const { container } = show(RENT);
    expect(hero(container)).toBe(
      "Estimated billUnverified estimate£5,040Income Tax and National Insurance on this income",
    );
    expect(notice()).toBe(
      "Unverified estimate Rental records are counted in full. Add the property in Accounts to set your share. Guidance, not advice. About these estimates",
    );
    expect(workings()).toEqual({
      rows: [
        ["Salary through PAYE", "£60,000"],
        ["Self-employed profit", "£0"],
        ["Your share of rental profit, before mortgage interest", "£18,000"],
        ["Savings interest and dividends", "£0"],
        ["Total income", "£78,000"],
        ["Personal Allowance", "£12,570"],
        ["Taxable income", "£65,430"],
        ["Income Tax on salary", "£11,432"],
        ["Income Tax on self-employed profit", "£0"],
        ["National Insurance on self-employed profit (Class 4)", "£0"],
        ["Tax on rental profit", "£7,200"],
        ["Tax credit for mortgage interest (Section 24)", "-£2,160minus £2,160"],
        // £11,432 + £7,200 - £2,160 = £16,472.
        ["Income Tax and Class 4 National Insurance for the year", "£16,472"],
        ["Tax taken through PAYE (estimate)", "-£11,432minus £11,432"],
        ["Estimated tax bill", "£5,040"],
      ],
      lines: [],
      payments:
        "Payment datesHow the bill is paidPayments on account (expected)All at onceHMRC usually asks for payments on account when the bill is £1,000 or more, so this estimate expects them.Due 31 January 2028£7,560This year's bill plus the first payment towards next yearDue 31 July 2028£2,520Second payment on accountAssumes you made no payments on account for 2026/27.",
    });
  });

  test("one rental property: its share on the unlinked records, its line in the workings", () => {
    const { container } = show(RENT, EMPLOYED, [flatA]);
    expect(hero(container)).toBe(
      "Estimated billUnverified estimate£2,520Income Tax and National Insurance on this income",
    );
    expect(notice()).toBe("Unverified estimate Guidance, not advice. About these estimates");
    expect(workings()).toEqual({
      rows: [
        ["Salary through PAYE", "£60,000"],
        ["Self-employed profit", "£0"],
        ["Your share of rental profit, before mortgage interest", "£9,000"],
        ["Savings interest and dividends", "£0"],
        ["Total income", "£69,000"],
        ["Personal Allowance", "£12,570"],
        ["Taxable income", "£56,430"],
        ["Income Tax on salary", "£11,432"],
        ["Income Tax on self-employed profit", "£0"],
        ["National Insurance on self-employed profit (Class 4)", "£0"],
        ["Tax on rental profit", "£3,600"],
        ["Tax credit for mortgage interest (Section 24)", "-£1,080minus £1,080"],
        // £11,432 + £3,600 - £1,080 = £13,952.
        ["Income Tax and Class 4 National Insurance for the year", "£13,952"],
        ["Tax taken through PAYE (estimate)", "-£11,432minus £11,432"],
        ["Estimated tax bill", "£2,520"],
      ],
      lines: [],
      payments:
        "Payment datesHow the bill is paidPayments on accountAll at once (expected)HMRC does not usually ask for payments on account when more than 80% of your tax for the year is taken at source, so this estimate expects one payment.Due 31 January 2028£2,520One payment for this year's bill, with nothing towards next yearAssumes you made no payments on account for 2026/27.",
    });
  });

  test("shares differ: an unlinked record counts in full beside a linked one", () => {
    const { container } = show(
      [
        ...RENT,
        rec({
          id: "rent-b",
          source: "rental",
          category: "rental_income",
          amount: 1000,
          accountId: "acc-b",
        }),
      ],
      EMPLOYED,
      [flatA, flatB],
    );
    expect(hero(container)).toBe(
      "Estimated billUnverified estimate£6,240Income Tax and National Insurance on this income",
    );
    expect(strip(container)).toEqual([
      "Income outside PAYE£21,000",
      "Income after expenses£10,200",
      "2026/27 Self Assessment bill due31 Jan 2028",
    ]);
    expect(notice()).toBe(
      "Unverified estimate Your rental properties have different shares. Link each rental record to its property so the right share is used. Guidance, not advice. About these estimates",
    );
    expect(workings()).toEqual({
      rows: [
        ["Salary through PAYE", "£60,000"],
        ["Self-employed profit", "£0"],
        ["Your share of rental profit, before mortgage interest", "£21,000"],
        ["Savings interest and dividends", "£0"],
        ["Total income", "£81,000"],
        ["Personal Allowance", "£12,570"],
        ["Taxable income", "£68,430"],
        ["Income Tax on salary", "£11,432"],
        ["Income Tax on self-employed profit", "£0"],
        ["National Insurance on self-employed profit (Class 4)", "£0"],
        ["Tax on rental profit", "£8,400"],
        ["Tax credit for mortgage interest (Section 24)", "-£2,160minus £2,160"],
        // £11,432 + £8,400 - £2,160 = £17,672.
        ["Income Tax and Class 4 National Insurance for the year", "£17,672"],
        ["Tax taken through PAYE (estimate)", "-£11,432minus £11,432"],
        ["Estimated tax bill", "£6,240"],
      ],
      lines: [],
      payments:
        "Payment datesHow the bill is paidPayments on account (expected)All at onceHMRC usually asks for payments on account when the bill is £1,000 or more, so this estimate expects them.Due 31 January 2028£9,360This year's bill plus the first payment towards next yearDue 31 July 2028£3,120Second payment on accountAssumes you made no payments on account for 2026/27.",
    });
  });

  test("mortgage interest above the rent: finance costs carried forward", () => {
    const { container } = show(
      [
        rec({
          id: "rent",
          source: "rental",
          category: "rental_income",
          amount: 500,
        }),
        rec({
          id: "mi",
          source: "rental",
          type: "expense",
          category: "mortgage_interest",
          amount: 800,
        }),
      ],
      EMPLOYED,
      [flatA],
    );
    expect(hero(container)).toBe(
      "Estimated billUnverified estimate£600Income Tax and National Insurance on this income",
    );
    expect(workings()).toEqual({
      rows: [
        ["Salary through PAYE", "£60,000"],
        ["Self-employed profit", "£0"],
        ["Your share of rental profit, before mortgage interest", "£3,000"],
        ["Savings interest and dividends", "£0"],
        ["Total income", "£63,000"],
        ["Personal Allowance", "£12,570"],
        ["Taxable income", "£50,430"],
        ["Income Tax on salary", "£11,432"],
        ["Income Tax on self-employed profit", "£0"],
        ["National Insurance on self-employed profit (Class 4)", "£0"],
        ["Tax on rental profit", "£1,200"],
        ["Tax credit for mortgage interest (Section 24)", "-£600minus £600"],
        // £11,432 + £1,200 - £600 = £12,032.
        ["Income Tax and Class 4 National Insurance for the year", "£12,032"],
        ["Tax taken through PAYE (estimate)", "-£11,432minus £11,432"],
        ["Estimated tax bill", "£600"],
      ],
      lines: [
        "£1,800 of mortgage interest could not be used this year. It carries forward to next year.",
      ],
      payments:
        "Payment datesHow the bill is paidPayments on accountAll at once (expected)HMRC does not usually ask for payments on account when the bill is under £1,000, so this estimate expects one payment.Due 31 January 2028£600One payment for this year's bill, with nothing towards next yearAssumes you made no payments on account for 2026/27.",
    });
  });

  test("small rent under the property allowance with mortgage interest", () => {
    const { container } = show(
      [
        rec({
          id: "rent",
          source: "rental",
          category: "rental_income",
          amount: 900,
          frequency: "one-off",
        }),
        rec({
          id: "mi",
          source: "rental",
          type: "expense",
          category: "mortgage_interest",
          amount: 600,
          frequency: "one-off",
        }),
      ],
      { ...EMPLOYED, annualSalary: 20_000 },
    );
    expect(hero(container)).toBe(
      "Estimated billUnverified estimate£0The estimate uses the property allowance, which is more than the expenses you recorded.",
    );
    expect(workings()).toEqual({
      rows: [
        ["Salary through PAYE", "£20,000"],
        ["Self-employed profit", "£0"],
        ["Your share of rental profit, before mortgage interest", "£0"],
        ["Savings interest and dividends", "£0"],
        ["Total income", "£20,000"],
        ["Personal Allowance", "£12,570"],
        ["Taxable income", "£7,430"],
        // PAYE tax by hand on £20,000: £7,430 at 20% = £1,486.
        ["Income Tax on salary", "£1,486"],
        ["Income Tax on self-employed profit", "£0"],
        ["National Insurance on self-employed profit (Class 4)", "£0"],
        ["Tax on rental profit", "£0"],
        ["Tax credit for mortgage interest (Section 24)", "£0"],
        // £1,486 alone: no other tax.
        ["Income Tax and Class 4 National Insurance for the year", "£1,486"],
        ["Tax taken through PAYE (estimate)", "-£1,486minus £1,486"],
        ["Estimated tax bill", "£0"],
      ],
      lines: [],
      payments: null,
    });
  });

  test("a Scottish taxpayer: the bands note joins the notice", () => {
    const { container } = show(RENT, { ...EMPLOYED, taxRegion: "SCOTLAND" }, [flatA]);
    expect(hero(container)).toBe(
      "Estimated billUnverified estimate£2,700Income Tax and National Insurance on this income",
    );
    expect(notice()).toBe(
      "Unverified estimate Uses Scottish rates on salary, self-employed profit and rent. Savings and dividends use UK rates. Guidance, not advice. About these estimates",
    );
  });
});

describe("Self Assessment characterisation: no estimate", () => {
  test("an employee with no salary: the prompt, no strip, no notice", () => {
    const { container } = show(MIXED, { ...EMPLOYED, annualSalary: null });
    expect(hero(container)).toBe(
      "Estimated billNot setAdd your salary to see an estimated tax bill. It decides the tax band your other income falls in.Add salaryHow the estimate is worked out",
    );
    expect(strip(container)).toEqual([]);
    expect(notice()).toBeNull();
    expect(workings()).toEqual({ rows: [], lines: [], payments: null });
  });

  test("expenses only: the add income prompt and no workings", () => {
    const { container } = show([
      rec({ id: "e", type: "expense", category: "office_costs", amount: 40 }),
    ]);
    expect(hero(container)).toBe(
      "Estimated billNot setAdd income outside PAYE, such as self-employment or rent, to see an estimated tax bill.",
    );
    expect(screen.queryByRole("button", { name: /How the estimate is worked out/ })).toBeNull();
  });
});
