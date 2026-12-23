import type { BuildContextPackInput } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { emptyUser } from "../testing/personas.js";
import {
  inMemoryPictureSource,
  inMemoryQueries,
  monthLabel,
  parseMonth,
  withFinancialPicture,
} from "./in-memory.js";

const data = (extra: Record<string, unknown>) => ({ ...emptyUser, ...extra });
const queriesOver = (input: BuildContextPackInput) => inMemoryQueries(async () => input);

const at = (value: string): number => {
  const month = parseMonth(value);
  if (month === null) {
    throw new Error(`not a month: ${value}`);
  }
  return month;
};

describe("parseMonth", () => {
  it("reads YYYY-MM back as the same month", () => {
    // monthLabel turns an index back into "YYYY-MM"; a parsed month must name the same month.
    for (const value of ["2026-03", "2026-01", "2026-12", "1999-07"]) {
      expect(monthLabel(at(value))).toBe(value);
    }
  });

  it("orders months by calendar, one step per month, across a year end", () => {
    // Calendar order: June 2025 < January 2026 < March 2026.
    expect(at("2025-06")).toBeLessThan(at("2026-01"));
    expect(at("2026-01")).toBeLessThan(at("2026-03"));
    // Consecutive months are one step apart, December 2026 to January 2027 included.
    expect(at("2026-04") - at("2026-03")).toBe(1);
    expect(at("2027-01") - at("2026-12")).toBe(1);
    // A year is twelve steps: March 2025 to March 2026.
    expect(at("2026-03") - at("2025-03")).toBe(12);
  });

  it("selects saved rows by month in a snapshot range, carrying the latest earlier one", async () => {
    // Rows in Nov 2025, Dec 2025, Jan 2026 and Feb 2026; the range is Dec 2025 to Jan 2026.
    // Dec and Jan fall inside; Nov is the latest row before the range (the seed); Feb is after.
    const rows = [
      { accountId: "a", year: 2025, month: 11, value: 1 },
      { accountId: "a", year: 2025, month: 12, value: 2 },
      { accountId: "a", year: 2026, month: 1, value: 3 },
      { accountId: "a", year: 2026, month: 2, value: 4 },
    ];
    const q = queriesOver(
      data({
        accounts: [{ id: "a", name: "A", type: "Current", balance: 1 }],
        accountDetails: rows,
      }),
    );
    const got = await q.getAccountSnapshots("u", { from: "2025-12", to: "2026-01" });
    expect(got.map((r) => r.value)).toEqual([1, 2, 3]);
  });

  it("refuses anything around or after the month", () => {
    for (const value of ["x2026-03", "2026-03x", "2026-03-01", "2026-13", "2026-00"]) {
      expect(parseMonth(value)).toBeNull();
    }
  });
});

describe("inMemoryPictureSource", () => {
  it("returns the stored rows, and empty lists when a kind is missing", async () => {
    const accounts = [{ id: "a1", name: "A", type: "Current", balance: 1 }];
    const accountDetails = [{ accountId: "a1", year: 2026, month: 1, value: 1 }];
    const budgetEntries = [{ id: "b1", name: "Rent", amount: 900 }];
    const full = inMemoryPictureSource(data({ accounts, accountDetails, budgetEntries }));
    expect(await full.accounts()).toEqual(accounts);
    expect(await full.accountDetails()).toEqual(accountDetails);
    expect(await full.budgetEntries()).toEqual(budgetEntries);
    const empty = inMemoryPictureSource(emptyUser);
    expect(await empty.accounts()).toEqual([]);
    expect(await empty.accountDetails()).toEqual([]);
    expect(await empty.budgetEntries()).toEqual([]);
  });
});

describe("withFinancialPicture", () => {
  it("builds the picture as of the date given", async () => {
    const input = data({
      accounts: [
        {
          id: "m1",
          name: "Mortgage",
          type: "Mortgage",
          balance: -150_000,
          fixedRateEndDate: "2030-06-15",
        },
      ],
    });
    const { picture } = await withFinancialPicture(input, new Date("2026-06-15T12:00:00Z"));
    // From 15 June 2026 to 15 June 2030 is exactly 4 years: 48 months, not yet ended.
    expect(picture.fixedRateEnds).toEqual([
      { accountId: "m1", date: "2030-06-15", monthsRemaining: 48, ended: false },
    ]);
  });
});

describe("inMemoryQueries.getAccounts", () => {
  it("returns an empty list when there are no accounts", async () => {
    expect(await queriesOver(emptyUser).getAccounts("u")).toEqual([]);
  });
});

describe("inMemoryQueries.getAccountSnapshots", () => {
  const accounts = [
    { id: "a", name: "A", type: "Current", balance: 1 },
    { id: "b", name: "B", type: "Current", balance: 1 },
  ];

  it("refuses an unreadable range with no rows", async () => {
    // A row before the range too, which a half-read range must not carry forward either.
    const q = queriesOver(
      data({
        accounts,
        accountDetails: [
          { accountId: "a", year: 2025, month: 6, value: 1 },
          { accountId: "a", year: 2026, month: 1, value: 1 },
        ],
      }),
    );
    expect(await q.getAccountSnapshots("u", { from: "bad", to: "2026-12" })).toEqual([]);
    expect(await q.getAccountSnapshots("u", { from: "2026-01", to: "bad" })).toEqual([]);
  });

  it("drops rows for accounts the user does not own and rows with an impossible date or value", async () => {
    const q = queriesOver(
      data({
        accounts,
        accountDetails: [
          { accountId: "a", year: 2026, month: 2, value: 10 },
          { accountId: "zzz", year: 2026, month: 2, value: 99 },
          { accountId: "a", year: "abc", month: 2, value: 99 },
          { accountId: "a", year: 2026.5, month: 2, value: 99 },
          { accountId: "a", year: 2026, month: 2.5, value: 99 },
          { accountId: "a", year: 2026, month: 0, value: 99 },
          { accountId: "a", year: 2026, month: 13, value: 99 },
          { accountId: "a", year: 2026, month: 3, value: "abc" },
        ],
      }),
    );
    // The range runs into 2027 so a month-13 row, if it were kept, would land inside it.
    const rows = await q.getAccountSnapshots("u", { from: "2026-01", to: "2027-12" });
    expect(rows).toEqual([{ accountId: "a", year: 2026, month: 2, value: 10, source: "manual" }]);
  });

  it("keeps the stored source and reads the snake_case account id", async () => {
    const q = queriesOver(
      data({
        accounts,
        accountDetails: [{ account_id: "b", year: 2026, month: 4, value: 5, source: "connected" }],
      }),
    );
    expect(await q.getAccountSnapshots("u", { from: "2026-01", to: "2026-12" })).toEqual([
      { accountId: "b", year: 2026, month: 4, value: 5, source: "connected" },
    ]);
  });

  it("carries forward each account's latest row before the range, however the rows were stored", async () => {
    // Account a has rows in January and March (stored newest first), then June. For a range
    // of May to December the carried row is March, the latest before May, and June is in range.
    const q = queriesOver(
      data({
        accounts,
        accountDetails: [
          { accountId: "b", year: 2026, month: 7, value: 70 },
          { accountId: "a", year: 2026, month: 6, value: 60 },
          { accountId: "a", year: 2026, month: 3, value: 30 },
          { accountId: "a", year: 2026, month: 1, value: 10 },
        ],
      }),
    );
    const rows = await q.getAccountSnapshots("u", { from: "2026-05", to: "2026-12" });
    expect(rows.map((r) => [r.accountId, r.month])).toEqual([
      ["a", 3],
      ["a", 6],
      ["b", 7],
    ]);
  });
});

describe("inMemoryQueries.getDataCoverage", () => {
  it("is empty when there are no rows", async () => {
    expect(await queriesOver(emptyUser).getDataCoverage("u")).toEqual([]);
  });

  it("reports first and last month, the count, the gaps and the sources", async () => {
    const q = queriesOver(
      data({
        accounts: [{ id: "a", name: "A", type: "Current", balance: 1 }],
        accountDetails: [
          { accountId: "a", year: 2026, month: 5, value: 1, source: "manual" },
          { accountId: "a", year: 2026, month: 1, value: 1, source: "onboarding" },
          { accountId: "a", year: 2026, month: 2, value: 1, source: "manual" },
        ],
      }),
    );
    // Months 1, 2 and 5 are recorded: 3 months, with March and April missing.
    expect(await q.getDataCoverage("u")).toEqual([
      {
        accountId: "a",
        firstMonth: "2026-01",
        lastMonth: "2026-05",
        recordedMonths: 3,
        gaps: [{ from: "2026-03", to: "2026-04" }],
        sources: ["manual", "onboarding"],
      },
    ]);
  });
});

const record = (id: string, extra: Record<string, unknown>) => ({
  id,
  type: "income",
  source: "rental",
  category: "rental_income",
  name: "",
  amount: 100,
  frequency: "one-off",
  endDate: null,
  ...extra,
});

describe("inMemoryQueries.getTaxRecords", () => {
  const range = { fromDate: "2026-04-06", toDate: "2027-04-05" };
  const ids = async (taxRecords: Array<unknown>) =>
    (await queriesOver(data({ taxRecords })).getTaxRecords("u", range)).map((r) => r.id);

  it("keeps one-off records dated on either end of the range, inclusive", async () => {
    expect(
      await ids([
        record("first-day", { date: "2026-04-06" }),
        record("last-day", { date: "2027-04-05" }),
        record("before", { date: "2026-04-05" }),
        record("after", { date: "2027-04-06" }),
      ]),
    ).toEqual(["first-day", "last-day"]);
  });

  it("compares the date part only, so a timestamp on the last day still counts", async () => {
    expect(await ids([record("stamped", { date: "2027-04-05T00:00:00Z" })])).toEqual(["stamped"]);
  });

  it("keeps monthly records that have not ended before the range starts", async () => {
    expect(
      await ids([
        record("open", { frequency: "monthly", date: "2025-01-01", endDate: null }),
        record("ends-on-first-day", {
          frequency: "monthly",
          date: "2025-01-01",
          endDate: "2026-04-06",
        }),
        record("ended-before", {
          frequency: "monthly",
          date: "2025-01-01",
          endDate: "2026-04-05",
        }),
        record("starts-after", { frequency: "monthly", date: "2027-04-06", endDate: null }),
      ]),
    ).toEqual(["open", "ends-on-first-day"]);
  });
});

/** The most a read returns, asked for more than that. */
const EVERY = 10_000;
const times = <T>(count: number, make: (i: number) => T) =>
  Array.from({ length: count }, (_, i) => make(i));

describe("inMemoryQueries.getDataCoverage, across a year end", () => {
  it("orders months by the calendar and closes no gap that is not there", async () => {
    // October, December and January: only November is missing.
    const q = queriesOver(
      data({
        accounts: [{ id: "a", name: "A", type: "Current", balance: 1 }],
        accountDetails: [
          { accountId: "a", year: 2026, month: 1, value: 1 },
          { accountId: "a", year: 2025, month: 12, value: 1 },
          { accountId: "a", year: 2025, month: 10, value: 1 },
        ],
      }),
    );
    expect(await q.getDataCoverage("u")).toMatchObject([
      {
        firstMonth: "2025-10",
        lastMonth: "2026-01",
        recordedMonths: 3,
        gaps: [{ from: "2025-11", to: "2025-11" }],
      },
    ]);
  });
});

const workEntry = (id: string, date: string, billed = false) => ({ id, date, billed });

describe("inMemoryQueries.getWorkLogEntries", () => {
  const range = { fromDate: "2026-04-06", toDate: "2027-04-05" };
  const read = async (workLogEntries: Array<unknown>, options: object = {}) => {
    const page = await queriesOver(data({ workLogEntries })).getWorkLogEntries("u", {
      ...range,
      limit: EVERY,
      ...options,
    });
    return { ids: page.entries.map((e) => e.id), total: page.total };
  };

  it("lists the range oldest first, both ends counted, a tie by id", async () => {
    const stored = [
      workEntry("last", "2027-04-05T00:00:00Z"),
      workEntry("tie-b", "2026-05-01"),
      workEntry("tie-a", "2026-05-01"),
      workEntry("first", "2026-04-06"),
      workEntry("before", "2026-04-05"),
      workEntry("after", "2027-04-06"),
    ];
    expect(await read(stored)).toEqual({ ids: ["first", "tie-a", "tie-b", "last"], total: 4 });
  });

  it("filters by billed only when asked", async () => {
    const stored = [workEntry("on", "2026-05-01", true), workEntry("off", "2026-05-02")];
    expect((await read(stored)).ids).toEqual(["on", "off"]);
    expect((await read(stored, { billed: true })).ids).toEqual(["on"]);
    expect((await read(stored, { billed: false })).ids).toEqual(["off"]);
  });

  it("stops at the limit asked for, and at 500 whatever is asked, but counts them all", async () => {
    const stored = times(501, (i) => workEntry(`w-${i}`, "2026-05-01"));
    const some = await read(stored, { limit: 2 });
    expect([some.ids.length, some.total]).toEqual([2, 501]);
    const all = await read(stored);
    expect([all.ids.length, all.total]).toEqual([500, 501]);
    expect(await queriesOver(emptyUser).getWorkLogEntries("u", { ...range, limit: 1 })).toEqual({
      entries: [],
      total: 0,
    });
  });
});

const invoice = (id: string, issueDate: string, status = "draft") => ({
  id,
  issueDate,
  status,
  workLogEntryIds: [],
});

const readInvoices = async (invoices: Array<unknown>, options: object = {}) => {
  const page = await queriesOver(data({ invoices })).getInvoices("u", {
    limit: EVERY,
    ...options,
  });
  return { ids: page.invoices.map((i) => i.id), total: page.total };
};

describe("inMemoryQueries.getInvoices", () => {
  it("lists the newest issue date first, a tie by id from the highest", async () => {
    const stored = [
      invoice("old", "2026-01-01"),
      invoice("tie-a", "2026-02-01"),
      invoice("tie-b", "2026-02-01"),
      invoice("new", "2026-03-01"),
    ];
    expect(await readInvoices(stored)).toEqual({ ids: ["new", "tie-b", "tie-a", "old"], total: 4 });
  });

  it("filters by status, and stops at the limit and at 500", async () => {
    const stored = [
      ...times(501, (i) => invoice(`i-${i}`, "2026-02-01")),
      invoice("paid", "2026-01-01", "paid"),
    ];
    expect(await readInvoices(stored, { status: "paid" })).toEqual({ ids: ["paid"], total: 1 });
    const some = await readInvoices(stored, { limit: 2 });
    expect([some.ids.length, some.total]).toEqual([2, 502]);
    expect((await readInvoices(stored)).ids).toHaveLength(500);
  });
});

const detail = (id: number, accountId: string, year: number, month: number) => ({
  id,
  accountId,
  year,
  month,
  value: 1,
});

const readBalances = async (accountDetails: Array<unknown>, options: object = {}) => {
  const page = await queriesOver(data({ accountDetails })).getBalances("u", {
    from: "2025-12",
    to: "2026-02",
    limit: EVERY,
    ...options,
  });
  return { ids: page.balances.map((b) => b.id), total: page.total };
};

describe("inMemoryQueries.getBalances", () => {
  it("lists both end months and nothing outside them, oldest first, a tie by account", async () => {
    const stored = [
      detail(1, "b", 2026, 2),
      detail(2, "a", 2026, 2),
      detail(3, "a", 2025, 12),
      detail(4, "a", 2025, 11),
      detail(5, "a", 2026, 3),
      detail(6, "b", 2026, 1),
    ];
    expect(await readBalances(stored)).toEqual({ ids: ["3", "6", "2", "1"], total: 4 });
    expect((await readBalances(stored, { accountIds: ["b"] })).ids).toEqual(["6", "1"]);
    // One month on its own is a range.
    expect((await readBalances(stored, { from: "2026-01", to: "2026-01" })).ids).toEqual(["6"]);
  });

  it("has no rows for a range it cannot read or one that runs backwards", async () => {
    const stored = [detail(1, "a", 2026, 1)];
    const none = { ids: [], total: 0 };
    expect(await readBalances(stored, { from: "bad" })).toEqual(none);
    expect(await readBalances(stored, { to: "bad" })).toEqual(none);
    expect(await readBalances(stored, { from: "2026-02", to: "2026-01" })).toEqual(none);
    expect(await readBalances([])).toEqual(none);
  });

  it("says a row with no source was typed in, and keeps the source of one that has it", async () => {
    const stored = [detail(1, "a", 2026, 1), { ...detail(2, "b", 2026, 1), source: "connected" }];
    const page = await queriesOver(data({ accountDetails: stored })).getBalances("u", {
      from: "2026-01",
      to: "2026-01",
      limit: EVERY,
    });
    expect(page.balances.map((b) => b.source)).toEqual(["manual", "connected"]);
  });

  it("stops at the limit and at 500", async () => {
    const stored = times(501, (i) => detail(i, "a", 2026, 1));
    const some = await readBalances(stored, { limit: 2 });
    expect([some.ids.length, some.total]).toEqual([2, 501]);
    expect((await readBalances(stored)).ids).toHaveLength(500);
  });
});

const stretch = (id: string, periodStart: string, periodEnd: string) => ({
  id,
  periodStart,
  periodEnd,
  hours: 7,
});

const readHours = async (payHours: Array<unknown>, options: object = {}) => {
  const page = await queriesOver(data({ payHours })).getPayHours("u", {
    fromDate: "2026-11-01",
    toDate: "2026-11-30",
    limit: EVERY,
    ...options,
  });
  return { ids: page.entries.map((e) => e.id), total: page.total };
};

describe("inMemoryQueries.getPayHours", () => {
  it("lists each stretch that shares a day with the range, oldest first", async () => {
    const stored = [
      stretch("starts-on-last-day", "2026-11-30", "2026-12-06"),
      stretch("second-week", "2026-11-09", "2026-11-15"),
      stretch("first-week", "2026-11-02", "2026-11-08"),
      stretch("ends-on-first-day", "2026-10-26", "2026-11-01"),
      stretch("before", "2026-10-19", "2026-10-31"),
      stretch("after", "2026-12-01", "2026-12-07"),
    ];
    expect(await readHours(stored)).toEqual({
      ids: ["ends-on-first-day", "first-week", "second-week", "starts-on-last-day"],
      total: 4,
    });
    expect(await readHours([])).toEqual({ ids: [], total: 0 });
  });

  it("stops at the limit and at 500", async () => {
    const stored = times(501, (i) => stretch(`h-${i}`, "2026-11-09", "2026-11-15"));
    const some = await readHours(stored, { limit: 2 });
    expect([some.ids.length, some.total]).toEqual([2, 501]);
    expect((await readHours(stored)).ids).toHaveLength(500);
  });
});

describe("inMemoryQueries, the shorter lists", () => {
  it("gives the newest check-ins first, up to the limit and 120", async () => {
    const months = ["2026-01", "2026-03", "2026-02"];
    const q = queriesOver(
      data({ checkIns: months.map((month) => ({ month, completedAt: null })) }),
    );
    const read = async (limit: number) => (await q.getCheckIns("u", { limit })).map((c) => c.month);
    expect(await read(EVERY)).toEqual(["2026-03", "2026-02", "2026-01"]);
    expect(await read(1)).toEqual(["2026-03"]);
    const many = queriesOver(
      data({ checkIns: times(121, () => ({ month: "2026-01", completedAt: null })) }),
    );
    expect(await many.getCheckIns("u", { limit: EVERY })).toHaveLength(120);
  });

  it("gives 100 savings goals at most", async () => {
    const q = queriesOver(data({ savingsGoals: times(101, (i) => ({ id: `g-${i}` })) }));
    expect(await q.getSavingsGoals("u")).toHaveLength(100);
  });

  it("gives budget entries up to the limit and 500, a missing owner read as sole", async () => {
    const stored = times(501, (i) => ({ id: `b-${i}`, amount: 1 }));
    const q = queriesOver(data({ budgetEntries: stored }));
    const some = await q.getBudgetEntries("u", { limit: 2 });
    expect(some.entries.map((e) => [e.id, e.ownership])).toEqual([
      ["b-0", "sole"],
      ["b-1", "sole"],
    ]);
    expect(some.total).toBe(501);
    expect((await q.getBudgetEntries("u", { limit: EVERY })).entries).toHaveLength(500);
  });
});
