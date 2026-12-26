// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import {
  businessReminderDatesAhead,
  dateReminderDay,
  hasReminderAccount,
  reminderDatesAhead,
} from "./date-reminders.js";

const mortgage = (fixedRateEndDate: string | null) => ({ type: "Mortgage", fixedRateEndDate });
const card = (promoZeroPercentUntil: string | null) => ({
  type: "Credit Card",
  promoZeroPercentUntil,
});

describe("dateReminderDay", () => {
  // Each worked out on a calendar.
  it.each([
    ["2027-03-10", "1w", "2027-03-03"],
    ["2027-03-10", "2w", "2027-02-24"],
    ["2027-01-05", "1w", "2026-12-29"],
    ["2027-06-15", "1m", "2027-05-15"],
    ["2027-02-15", "3m", "2026-11-15"],
    ["2027-01-31", "1m", "2026-12-31"],
    ["2027-07-31", "1m", "2027-06-30"],
    ["2027-05-31", "3m", "2027-02-28"],
    ["2028-05-31", "3m", "2028-02-29"],
    ["2027-08-31", "6m", "2027-02-28"],
    ["2027-03-31", "6m", "2026-09-30"],
  ] as const)("%s, %s before, is %s", (date, lead, day) => {
    expect(dateReminderDay(date, lead)).toBe(day);
  });

  it("refuses something that is not a date", () => {
    expect(() => dateReminderDay("soon", "1w")).toThrow('Not an ISO date (YYYY-MM-DD): "soon"');
  });
});

describe("businessReminderDatesAhead", () => {
  it("lists what still has to be done after today, soonest first", () => {
    const one = { id: "a", name: "VAT Return", repeats: "quarterly", doneOn: null } as const;
    const dates = [
      { ...one, dueOn: "2027-02-07", doneOn: "2026-11-07" },
      { ...one, id: "b", dueOn: "2027-01-04" },
      { ...one, id: "c", dueOn: "2026-12-22" },
      { ...one, id: "d", dueOn: "2027-03-01", repeats: "never", doneOn: "2026-12-01" } as const,
    ];
    expect(businessReminderDatesAhead(dates, "2026-12-22")).toEqual([
      { kind: "business", date: "2027-01-04" },
      { kind: "business", date: "2027-02-07" },
    ]);
  });

  it("lists more than a kind holds, so near ones with no reminder left hide no later one", () => {
    const dates = Array.from({ length: 9 }, (_, i) => ({
      id: String(i),
      name: "PAYE payment",
      dueOn: `2027-01-1${i}`,
      repeats: "never" as const,
    }));
    expect(businessReminderDatesAhead(dates, "2026-12-22")).toHaveLength(9);
  });
});

describe("reminderDatesAhead", () => {
  const today = "2026-12-22";

  it("lists fixed rate end dates after today, soonest first, each date once", () => {
    const accounts = [
      mortgage("2028-01-31"),
      mortgage("2027-03-31"),
      mortgage("2027-03-31"),
      mortgage("2026-12-23"),
      mortgage("2026-12-22"),
      mortgage("2025-01-01"),
      mortgage(null),
      { type: "Mortgage" },
      card("2027-04-04"),
    ];
    expect(reminderDatesAhead("fixedRate", accounts, today)).toEqual([
      { kind: "fixedRate", date: "2026-12-23" },
      { kind: "fixedRate", date: "2027-03-31" },
      { kind: "fixedRate", date: "2028-01-31" },
    ]);
  });

  it("lists cards' 0% end dates, and no date left behind on another type of account", () => {
    const accounts = [
      card("2027-04-04"),
      { type: "Loan", promoZeroPercentUntil: "2027-02-02", fixedRateEndDate: "2027-02-02" },
    ];
    expect(reminderDatesAhead("zeroPercent", accounts, today)).toEqual([
      { kind: "zeroPercent", date: "2027-04-04" },
    ]);
    expect(reminderDatesAhead("fixedRate", accounts, today)).toEqual([]);
  });

  it("keeps the 8 soonest", () => {
    const days = ["09", "08", "07", "06", "05", "04", "03", "02", "01"];
    const dates = reminderDatesAhead(
      "zeroPercent",
      days.map((d) => card(`2027-01-${d}`)),
      today,
    );
    expect(dates.map(({ date }) => date.slice(8))).toEqual([...days].reverse().slice(0, 8));
  });

  // GOV.UK, "Pay your Self Assessment tax bill" (read 22 Dec 2026): 31 January is the balancing
  // payment for the previous tax year and the first payment on account, 31 July the second. The
  // 2025/26 year ended on 5 April 2026, so its bill is due on 31 January 2027.
  it.each([
    ["2026-12-22", ["2027-01-31", "2025/26"], ["2027-07-31"]],
    ["2027-01-30", ["2027-01-31", "2025/26"], ["2027-07-31"]],
    ["2027-01-31", ["2027-07-31"], ["2028-01-31", "2026/27"]],
    ["2027-04-05", ["2027-07-31"], ["2028-01-31", "2026/27"]],
    ["2027-04-06", ["2027-07-31"], ["2028-01-31", "2026/27"]],
    ["2027-07-30", ["2027-07-31"], ["2028-01-31", "2026/27"]],
    ["2027-07-31", ["2028-01-31", "2026/27"], ["2028-07-31"]],
  ])("on %s the next two Self Assessment payment dates are right", (day, first, second) => {
    const dates = reminderDatesAhead("selfAssessment", [], day).map((d) =>
      d.kind === "selfAssessment" && d.payment === "january" ? [d.date, d.taxYear] : [d.date],
    );
    expect(dates).toEqual([first, second]);
  });

  it("names 2099/00 across the century", () => {
    expect(reminderDatesAhead("selfAssessment", [], "2100-08-01")[0]).toEqual({
      kind: "selfAssessment",
      date: "2101-01-31",
      payment: "january",
      taxYear: "2099/00",
    });
  });
});

it("hasReminderAccount looks only at the account type the date belongs to", () => {
  expect(hasReminderAccount("fixedRate", [mortgage(null)])).toBe(true);
  expect(hasReminderAccount("zeroPercent", [mortgage(null)])).toBe(false);
  expect(hasReminderAccount("zeroPercent", [card(null)])).toBe(true);
  expect(hasReminderAccount("zeroPercent", [mortgage(null), card(null)])).toBe(true);
  expect(hasReminderAccount("fixedRate", [card(null)])).toBe(false);
});

it("reaches no test vector module, so the phone's bundle carries none", () => {
  const seen = new Set<string>();
  const reach = (file: string) => {
    if (seen.has(file)) {
      return;
    }
    seen.add(file);
    const source = readFileSync(file, "utf8");
    for (const m of source.matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+"(\.[^"]+)"/gms)) {
      reach(resolve(dirname(file), String(m[1]).replace(/\.js$/, ".ts")));
    }
  };
  reach(resolve(__dirname, "date-reminders.ts"));
  const files = [...seen];
  expect(files.some((f) => f.endsWith("self-assessment-page.ts"))).toBe(true);
  expect(files.filter((f) => /test-vectors|tax-year-verification\.ts$/.test(f))).toEqual([]);
});
