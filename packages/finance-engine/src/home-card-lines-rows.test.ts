// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { selectHomeCardLinesFromRows } from "./home-card-lines-rows.js";
import type { HomeCardLinesRows } from "./home-card-lines-rows.js";

const pot = { id: "pot", name: "Pot", type: "Pension", balance: 10_000 } as const;
const profile = {
  country: "GB",
  employmentType: "employed",
  annualSalary: 30_000,
  pensionPercent: 5,
  pensionEmployerPercent: 3,
} as const;

const lines = (rows: Partial<HomeCardLinesRows> = {}) =>
  selectHomeCardLinesFromRows({
    accounts: [pot],
    closedAccounts: [],
    details: [],
    profile,
    currentMonth: "2026-11",
    latestCheckInMonth: "2026-10",
    debts: [],
    asOf: new Date("2026-11-20T12:00:00Z"),
    ...rows,
  });

describe("selectHomeCardLinesFromRows", () => {
  it("pays the workplace pension in from pay: 8% of £30,000 is £200 a month", () => {
    expect(lines().pension?.monthly).toBe(200);
    expect(lines().pension?.estimate?.at(-1)).toMatchObject({ month: "2027-11", value: 12_400 });
  });

  it.each([
    ["outside the UK", { profile: { ...profile, country: "IE" } }],
    ["before the first tax year Flump holds", { asOf: new Date("2020-01-10T12:00:00Z") }],
    ["with no pay saved", { profile: null }],
  ])("counts nothing from pay %s", (_when, rows) => {
    expect(lines(rows).pension).toBeNull();
  });

  it("is checked in only when the latest check-in is this month's", () => {
    expect(lines().pension?.checkedIn).toBe(false);
    expect(lines({ latestCheckInMonth: "2026-11" }).pension?.checkedIn).toBe(true);
    expect(lines({ latestCheckInMonth: null }).pension?.checkedIn).toBe(false);
  });

  it("counts a closed account in the months before it closed", () => {
    const closed = { ...pot, id: "old", balance: 0, closedOn: "2026-10-31" };
    const details = [
      { accountId: "pot", year: 2026, month: 9, value: 9000 },
      { accountId: "old", year: 2026, month: 9, value: 500 },
    ];
    expect(lines({ closedAccounts: [closed], details }).pension?.recorded[0]).toMatchObject({
      month: "2026-09",
      value: 9500,
    });
  });
});
