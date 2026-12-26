import { afterEach, describe, expect, it } from "vite-plus/test";
import { shortId, shortIdKey } from "../../short-ids.js";
import { callResult } from "../../testing/call-result.js";
import { connectTestClient, SHOW_DETAILS, TEST_TOKEN } from "../../testing/client.js";
import type { TestHarness, ToolArguments } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import type {
  McpBalance,
  McpBudgetEntry,
  McpCheckIn,
  McpInvoice,
  McpPayHoursEntry,
  McpSavingsGoal,
  McpWorkLogEntry,
} from "../../types.js";
import { listBalancesResult } from "./listBalances.js";
import { listBudgetEntriesResult } from "./listBudgetEntries.js";
import { listCheckInsResult } from "./listCheckIns.js";
import { listHoursLogResult } from "./listHoursLog.js";
import { listInvoicesResult } from "./listInvoices.js";
import { listSavingsGoalsResult } from "./listSavingsGoals.js";
import { listWorkLogResult } from "./listWorkLog.js";

const AT = "2026-12-01T09:00:00.000Z";
const FULL = { ...TEST_TOKEN, scopes: ["mcp:read:full" as const], anonymizeInstitutions: false };
const key = shortIdKey(TEST_TOKEN);
const times = <T>(count: number, make: (i: number) => T) =>
  Array.from({ length: count }, (_, i) => make(i));
const byShortId = (prefix: "hrs" | "wl", ids: ReadonlyArray<string>) =>
  ids.map((id) => shortId(key, prefix, id)).sort((a, b) => a.localeCompare(b));

let h: TestHarness;
afterEach(async () => {
  await h.close();
});

const errorOf = async (name: string, args: ToolArguments) => {
  const res = await h.client.callTool({ name, arguments: args });
  expect(res.isError).toBe(true);
  return h.callJson(name, args);
};

const stretch = (id: string, start: string): McpPayHoursEntry => ({
  id,
  periodStart: `${start}T00:00:00.000Z`,
  periodEnd: `${start}T00:00:00.000Z`,
  hours: 7,
  updatedAt: AT,
});

const hoursAnswer = (entries: Array<McpPayHoursEntry>) => {
  h.provider.getPayHours = async () => ({
    entries,
    total: entries.length,
    loggedHoursAWeek: null,
  });
};

describe("list_hours_log", () => {
  const range = { fromDate: "2026-01-01", toDate: "2026-12-31" };

  it("gives whole days, oldest first, with a tie broken the same way every time", async () => {
    h = await connectTestClient(emptyUser);
    const sameDay = ["a", "b", "c", "d"];
    hoursAnswer([
      stretch("late", "2026-03-02"),
      ...sameDay.map((id) => stretch(id, "2026-03-01")),
      stretch("early", "2026-02-01"),
    ]);
    const { result } = await callResult(listHoursLogResult, h, "list_hours_log", range);
    expect(result.rows.map((r) => [r.periodStart, r.periodEnd, r.id])).toEqual([
      ["2026-02-01", "2026-02-01", shortId(key, "hrs", "early")],
      ...byShortId("hrs", sameDay).map((id) => ["2026-03-01", "2026-03-01", id]),
      ["2026-03-02", "2026-03-02", shortId(key, "hrs", "late")],
    ]);
  });

  it("returns 500 rows at most, whatever it is handed", async () => {
    h = await connectTestClient(emptyUser);
    hoursAnswer(times(501, (i) => stretch(`h-${i}`, "2026-03-01")));
    const { result } = await callResult(listHoursLogResult, h, "list_hours_log", range);
    expect([result.rows.length, result.rowCount, result.rowsTruncated]).toEqual([500, 501, true]);
  });
});

const workLogEntry = (id: string, date: string): McpWorkLogEntry => ({
  id,
  date: `${date}T00:00:00.000Z`,
  description: "",
  hoursWorked: 1,
  hourlyRate: 40,
  amount: 40,
  billed: false,
  clientName: null,
  updatedAt: AT,
});

describe("list_work_log", () => {
  const range = { fromDate: "2026-01-01", toDate: "2026-12-31" };

  it("gives whole days, oldest first, with a tie broken the same way every time", async () => {
    h = await connectTestClient(emptyUser);
    const sameDay = ["a", "b", "c", "d"];
    const entries = [
      workLogEntry("late", "2026-03-02"),
      ...sameDay.map((id) => workLogEntry(id, "2026-03-01")),
      workLogEntry("early", "2026-02-01"),
    ];
    h.provider.getWorkLogEntries = async () => ({ entries, total: entries.length });
    const { result } = await callResult(listWorkLogResult, h, "list_work_log", range);
    expect(result.rows.map((r) => [r.date, r.id])).toEqual([
      ["2026-02-01", shortId(key, "wl", "early")],
      ...byShortId("wl", sameDay).map((id) => ["2026-03-01", id]),
      ["2026-03-02", shortId(key, "wl", "late")],
    ]);
  });

  it("returns 500 rows at most, and asks for billed entries only when told to", async () => {
    h = await connectTestClient(emptyUser);
    const asked: Array<unknown> = [];
    h.provider.getWorkLogEntries = async (_userId, options) => {
      asked.push(options);
      return { entries: times(501, (i) => workLogEntry(`w-${i}`, "2026-03-01")), total: 501 };
    };
    const { result } = await callResult(listWorkLogResult, h, "list_work_log", range);
    expect([result.rows.length, result.rowCount, result.rowsTruncated]).toEqual([500, 501, true]);
    await callResult(listWorkLogResult, h, "list_work_log", { ...range, billed: false });
    expect(asked).toStrictEqual([
      { ...range, limit: 500 },
      { ...range, billed: false, limit: 500 },
    ]);
  });
});

describe.each([
  ["list_hours_log", listHoursLogResult],
  ["list_work_log", listWorkLogResult],
])("the range of days %s takes", (tool, schema) => {
  const day = { fromDate: "2026-03-01", toDate: "2026-03-01" };

  it("can be one day", async () => {
    h = await connectTestClient(emptyUser);
    const { result } = await callResult(schema, h, tool, day);
    expect(result.rows).toEqual([]);
  });

  it.each([
    ["a day that does not exist", { toDate: "2026-02-30" }, "toDate", /real date/, /exists/],
    [
      "days the wrong way round",
      { fromDate: "2026-03-02" },
      "fromDate",
      /after toDate/,
      /before toDate/,
    ],
  ])(
    "cannot be %s, and the answer says how to put it right",
    async (_name, over, field, message, hint) => {
      h = await connectTestClient(emptyUser);
      expect(await errorOf(tool, { ...day, ...over })).toMatchObject({
        error: {
          code: "INVALID_ARGUMENT",
          field,
          message: expect.stringMatching(message),
          hint: expect.stringMatching(hint),
        },
      });
    },
  );
});

const checkIn = (month: string): McpCheckIn => ({
  month,
  completedAt: AT,
  accountsWithBalance: 1,
});

describe("list_check_ins", () => {
  it("puts the newest month first and says where the rows came from", async () => {
    h = await connectTestClient(emptyUser);
    h.provider.getCheckIns = async () => ["2026-01", "2026-03", "2026-02"].map(checkIn);
    const out = await callResult(listCheckInsResult, h, "list_check_ins");
    expect(out.result.rows.map((r) => r.month)).toEqual(["2026-03", "2026-02", "2026-01"]);
    expect(out.result.latestCompletedMonth).toBe("2026-03");
    expect(out.provenance).toMatchObject({
      rows: "snapshot_checkins",
      accountsWithBalance: "account_details",
    });
  });

  it("returns 120 months at most, ten years of them", async () => {
    h = await connectTestClient(emptyUser);
    h.provider.getCheckIns = async () => times(121, () => checkIn("2026-01"));
    const { result } = await callResult(listCheckInsResult, h, "list_check_ins");
    expect(result.rows).toHaveLength(120);
  });
});

const balance = (i: number): McpBalance => ({
  id: String(i),
  accountId: "a",
  year: 2026,
  month: 1,
  value: 1,
  source: "manual",
  updatedAt: AT,
});

describe("list_balances", () => {
  const months = { fromMonth: "2026-01", toMonth: "2026-01" };

  it("takes one month, returns 500 rows at most, and says where they came from", async () => {
    h = await connectTestClient(emptyUser);
    h.provider.getBalances = async () => ({ balances: times(501, balance), total: 501 });
    const out = await callResult(listBalancesResult, h, "list_balances", months);
    expect([out.result.rows.length, out.result.rowCount, out.result.rowsTruncated]).toEqual([
      500,
      501,
      true,
    ]);
    expect(out.provenance).toMatchObject({ rows: "account_history" });
  });

  it("names what is wrong with a backwards range and with an account it does not know", async () => {
    h = await connectTestClient(emptyUser);
    expect(await errorOf("list_balances", { ...months, fromMonth: "2026-02" })).toMatchObject({
      error: { code: "INVALID_ARGUMENT", field: "fromMonth", hint: expect.stringMatching(/\S/) },
    });
    expect(
      await errorOf("list_balances", { ...months, accountIds: ["acc_000000000000"] }),
    ).toMatchObject({
      error: {
        code: "NOT_FOUND",
        field: "accountIds",
        hint: expect.stringContaining("list_accounts"),
      },
    });
  });
});

const invoice = (i: number): McpInvoice => ({
  id: `i-${i}`,
  invoiceNumber: `INV-${i}`,
  ownNumber: false,
  status: "paid",
  clientName: "A client",
  issueDate: "2026-02-01T00:00:00.000Z",
  dueDate: "2026-03-03T00:00:00.000Z",
  paidDate: "2026-02-20T00:00:00.000Z",
  lineCount: 0,
  subtotal: 1,
  vatRatePct: null,
  vatAmount: 0,
  total: 1,
  inSelfAssessment: false,
  workLogEntryIds: [],
  updatedAt: AT,
});

describe("list_invoices", () => {
  it("gives whole days and 500 rows at most, and filters by status only when told to", async () => {
    h = await connectTestClient(emptyUser);
    const asked: Array<unknown> = [];
    h.provider.getInvoices = async (_userId, options) => {
      asked.push(options);
      return { invoices: times(501, invoice), total: 501, settingsUpdatedAt: null };
    };
    const { result } = await callResult(listInvoicesResult, h, "list_invoices");
    expect([result.rows.length, result.rowCount, result.rowsTruncated]).toEqual([500, 501, true]);
    expect(result.rows[0]).toMatchObject({
      issueDate: "2026-02-01",
      dueDate: "2026-03-03",
      paidDate: "2026-02-20",
    });
    await callResult(listInvoicesResult, h, "list_invoices", { status: "paid" });
    expect(asked).toStrictEqual([{ limit: 500 }, { status: "paid", limit: 500 }]);
  });
});

const goal = (id: string, over: Partial<McpSavingsGoal> = {}): McpSavingsGoal => ({
  id,
  accountId: "saver",
  targetAmount: 100,
  targetDate: "2027-06-30T00:00:00.000Z",
  label: "Rainy day",
  updatedAt: AT,
  ...over,
});

describe("list_savings_goals", () => {
  const saver = {
    ...emptyUser,
    accounts: [{ id: "saver", name: "Saver", type: "Saving", balance: 1 }],
  };

  it("keeps what the person left blank as blank, not as £0 or the word null", async () => {
    h = await connectTestClient(saver, { token: FULL, dataAccess: SHOW_DETAILS });
    h.provider.getSavingsGoals = async () => [
      goal("set"),
      goal("blank", { targetAmount: null, targetDate: null, label: null }),
    ];
    const out = await callResult(listSavingsGoalsResult, h, "list_savings_goals");
    expect(out.result.rows).toMatchObject([
      { targetAmountGbp: 100, targetDate: "2027-06-30", label: "Rainy day" },
      { targetAmountGbp: null, targetDate: null, label: null },
    ]);
    expect(out.provenance).toMatchObject({ rows: "account_goals" });
  });

  it("returns 100 goals at most", async () => {
    h = await connectTestClient(saver);
    h.provider.getSavingsGoals = async () => times(101, (i) => goal(`g-${i}`));
    const { result } = await callResult(listSavingsGoalsResult, h, "list_savings_goals");
    expect(result.rows).toHaveLength(100);
  });
});

const budgetEntry = (i: number, frequency: string): McpBudgetEntry => ({
  id: `b-${i}`,
  category: "Food",
  name: "Groceries",
  amount: 10,
  frequency,
  isIncome: false,
  isEssential: true,
  ownership: "sole",
  sharePercent: null,
  linkKind: null,
  linkAccountId: null,
  startMonth: null,
  endMonth: null,
  amountChanges: [],
  dueMonths: [],
  oneOff: false,
  paymentDay: null,
  updatedAt: AT,
});

describe("list_budget_entries", () => {
  it("keeps each entry's own frequency, and reads one it does not know as monthly", async () => {
    h = await connectTestClient(emptyUser);
    const entries = ["weekly", "monthly", "annual", "hourly"].map((f, i) => budgetEntry(i, f));
    h.provider.getBudgetEntries = async () => ({ entries, total: entries.length });
    const { result } = await callResult(listBudgetEntriesResult, h, "list_budget_entries");
    expect(result.rows.map((r) => r.frequency)).toEqual(["weekly", "monthly", "annual", "monthly"]);
  });

  it("gives the day a cost is paid only where there is one", async () => {
    h = await connectTestClient(emptyUser);
    const entries = [{ ...budgetEntry(0, "monthly"), paymentDay: 14 }, budgetEntry(1, "monthly")];
    h.provider.getBudgetEntries = async () => ({ entries, total: entries.length });
    const { result } = await callResult(listBudgetEntriesResult, h, "list_budget_entries");
    expect(result.rows.map((row) => row.paymentDay)).toEqual([14, undefined]);
  });

  it("returns 500 rows at most and says the list is cut", async () => {
    h = await connectTestClient(emptyUser);
    h.provider.getBudgetEntries = async () => ({
      entries: times(501, (i) => budgetEntry(i, "monthly")),
      total: 501,
    });
    const { result } = await callResult(listBudgetEntriesResult, h, "list_budget_entries");
    expect([result.rows.length, result.rowCount, result.rowsTruncated]).toEqual([500, 501, true]);
  });
});
