import { afterAll, describe, expect, it, vi } from "vite-plus/test";
import {
  addUkCalendarMonths,
  getUkCalendarDate,
  getUkCalendarDateNumbers,
  getUkClockHour,
  getUkMonth,
} from "./ukClock.js";

const originalTz = process.env.TZ;

// The formatter is built when the module loads, so each zone loads it fresh.
async function loadUnder(tz: string) {
  process.env.TZ = tz;
  vi.resetModules();
  return import("./ukClock.js");
}

afterAll(() => {
  if (originalTz === undefined) {
    delete process.env.TZ;
  } else {
    process.env.TZ = originalTz;
  }
  vi.resetModules();
});

describe("the UK calendar date", () => {
  it("turns over at London midnight, an hour before UTC in summer", () => {
    // 23:30 UTC on 15 July is 00:30 BST on 16 July.
    expect(getUkCalendarDate(new Date("2026-07-15T23:30:00Z"))).toBe("2026-07-16");
    // 23:30 UTC on 15 January is 23:30 GMT.
    expect(getUkCalendarDate(new Date("2026-01-15T23:30:00Z"))).toBe("2026-01-15");
  });

  it("does not follow the zone of the server", async () => {
    // Midday UTC on 5 April is already 6 April in Kiritimati (UTC+14).
    const ahead = await loadUnder("Pacific/Kiritimati");
    expect(ahead.getUkCalendarDate(new Date("2026-04-05T12:00:00Z"))).toBe("2026-04-05");
    // 05:30 UTC on 6 April is still 5 April in Los Angeles (UTC-7).
    const behind = await loadUnder("America/Los_Angeles");
    expect(behind.getUkCalendarDate(new Date("2026-04-06T05:30:00Z"))).toBe("2026-04-06");
    expect(behind.getUkClockHour(new Date("2026-04-06T05:30:00Z"))).toBe(6);
  });

  it("gives the month, and the parts as numbers", () => {
    const newYear = new Date("2027-01-01T00:00:00Z");
    expect(getUkMonth(newYear)).toBe("2027-01");
    expect(getUkCalendarDateNumbers(newYear)).toEqual([2027, 1, 1]);
  });
});

describe("the UK clock hour", () => {
  it("is GMT in winter and BST in summer, and midnight is 0", () => {
    expect(getUkClockHour(new Date("2026-01-15T09:00:00Z"))).toBe(9);
    expect(getUkClockHour(new Date("2026-07-15T08:00:00Z"))).toBe(9);
    expect(getUkClockHour(new Date("2026-07-15T23:30:00Z"))).toBe(0);
  });
});

const step = (start: string, months: number) =>
  addUkCalendarMonths(new Date(start), months).toISOString();

describe("addUkCalendarMonths", () => {
  it("clamps to the end of a shorter month and skips none", () => {
    expect(step("2026-01-31T10:00:00Z", 1)).toBe("2026-02-28T12:00:00.000Z");
    expect(step("2028-01-31T10:00:00Z", 1)).toBe("2028-02-29T12:00:00.000Z");
    expect(step("2026-01-31T10:00:00Z", 2)).toBe("2026-03-31T12:00:00.000Z");
  });

  it("crosses a year in both directions", () => {
    expect(step("2026-11-15T10:00:00Z", 3)).toBe("2027-02-15T12:00:00.000Z");
    expect(step("2026-01-15T10:00:00Z", -1)).toBe("2025-12-15T12:00:00.000Z");
  });

  it("starts from the UK date, not the UTC one", () => {
    // 23:30 UTC on 30 June is 1 July in London.
    expect(step("2026-06-30T23:30:00Z", 1)).toBe("2026-08-01T12:00:00.000Z");
  });
});
