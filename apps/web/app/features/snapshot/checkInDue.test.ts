// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { CHECK_IN_ROUTE, isCheckInDue } from "./checkInDue";

describe("isCheckInDue", () => {
  it("is due before the first check-in", () => {
    expect(isCheckInDue({ currentMonth: "2026-11", lastCheckInMonth: null })).toBe(true);
  });

  it("is not due once this month's check-in is done", () => {
    expect(isCheckInDue({ currentMonth: "2026-11", lastCheckInMonth: "2026-11" })).toBe(false);
  });

  it("waits for the chosen check-in day when last month was recorded", () => {
    const base = { currentMonth: "2026-11", lastCheckInMonth: "2026-10", checkInDay: 28 };
    expect(isCheckInDue({ ...base, today: "2026-11-05" })).toBe(false);
    expect(isCheckInDue({ ...base, today: "2026-11-27" })).toBe(false);
    expect(isCheckInDue({ ...base, today: "2026-11-28" })).toBe(true);
  });

  it("is due straight away when last month was not recorded either", () => {
    expect(
      isCheckInDue({
        currentMonth: "2026-11",
        lastCheckInMonth: "2026-09",
        checkInDay: 28,
        today: "2026-11-05",
      }),
    ).toBe(true);
  });

  it("is due when the last check-in could not be read (CH-3)", () => {
    expect(
      isCheckInDue({ currentMonth: "2026-11", lastCheckInMonth: undefined, today: "2026-11-02" }),
    ).toBe(true);
  });
});

describe("CHECK_IN_ROUTE", () => {
  it("keeps money out of the link", () => {
    expect(CHECK_IN_ROUTE).toBe("/app/accounts/history?checkIn=1");
  });
});
