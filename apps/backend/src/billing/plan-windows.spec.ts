import { describe, expect, it } from "vite-plus/test";
import { londonDayStart, londonMonthWindow, ukTaxYearDateWindow } from "./plan-windows";

describe("londonMonthWindow", () => {
  it("handles GMT winter months (January)", () => {
    // Jan 2026 is GMT (UTC+0): 2026-01-01T00:00:00Z .. 2026-02-01T00:00:00Z
    const w = londonMonthWindow(new Date("2026-01-15T14:30:00.000Z"));
    expect(w).toEqual({
      monthKey: "2026-01",
      startDate: "2026-01-01",
      endDate: "2026-01-31",
      startUtc: new Date("2026-01-01T00:00:00.000Z"),
      endUtc: new Date("2026-02-01T00:00:00.000Z"),
    });
  });

  it("handles BST transition at the end of March (clocks forward 29 Mar 2026)", () => {
    // 2026-03-31T22:59:59.999Z is 23:59:59.999 BST on 31 March 2026.
    // March began in GMT (2026-03-01T00:00:00Z) and ends at 2026-03-31T23:00:00Z (00:00 BST 1 Apr).
    const marchEnd = londonMonthWindow(new Date("2026-03-31T22:59:59.999Z"));
    expect(marchEnd).toEqual({
      monthKey: "2026-03",
      startDate: "2026-03-01",
      endDate: "2026-03-31",
      startUtc: new Date("2026-03-01T00:00:00.000Z"),
      endUtc: new Date("2026-03-31T23:00:00.000Z"),
    });

    // 1ms later: 2026-03-31T23:00:00.000Z is 2026-04-01 00:00:00 BST in London!
    // April begins at 2026-03-31T23:00:00Z and ends at 2026-04-30T23:00:00Z.
    const aprilStart = londonMonthWindow(new Date("2026-03-31T23:00:00.000Z"));
    expect(aprilStart).toEqual({
      monthKey: "2026-04",
      startDate: "2026-04-01",
      endDate: "2026-04-30",
      startUtc: new Date("2026-03-31T23:00:00.000Z"),
      endUtc: new Date("2026-04-30T23:00:00.000Z"),
    });
  });

  it("handles BST -> GMT transition at the end of October (clocks back 25 Oct 2026)", () => {
    // 1 Oct 2026 is in BST (starts 2026-09-30T23:00:00Z), but 1 Nov 2026 is in GMT (starts 2026-11-01T00:00:00Z).
    const octEnd = londonMonthWindow(new Date("2026-10-31T23:59:59.999Z"));
    expect(octEnd).toEqual({
      monthKey: "2026-10",
      startDate: "2026-10-01",
      endDate: "2026-10-31",
      startUtc: new Date("2026-09-30T23:00:00.000Z"),
      endUtc: new Date("2026-11-01T00:00:00.000Z"),
    });

    const novStart = londonMonthWindow(new Date("2026-11-01T00:00:00.000Z"));
    expect(novStart).toEqual({
      monthKey: "2026-11",
      startDate: "2026-11-01",
      endDate: "2026-11-30",
      startUtc: new Date("2026-11-01T00:00:00.000Z"),
      endUtc: new Date("2026-12-01T00:00:00.000Z"),
    });
  });

  it("handles December rollover and leap-year February", () => {
    // 2026-12-31T23:59:59Z -> Dec 2026; 2028-02-29 -> Feb 2028 has 29 days
    expect(londonMonthWindow(new Date("2026-12-31T23:59:59.000Z"))).toEqual({
      monthKey: "2026-12",
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      startUtc: new Date("2026-12-01T00:00:00.000Z"),
      endUtc: new Date("2027-01-01T00:00:00.000Z"),
    });
    expect(londonMonthWindow(new Date("2028-02-29T12:00:00.000Z"))).toEqual({
      monthKey: "2028-02",
      startDate: "2028-02-01",
      endDate: "2028-02-29",
      startUtc: new Date("2028-02-01T00:00:00.000Z"),
      endUtc: new Date("2028-03-01T00:00:00.000Z"),
    });
  });
});

describe("ukTaxYearDateWindow", () => {
  it("switches tax years at 00:00 BST on 6 April (23:00Z on 5 April)", () => {
    // Hand-worked: 2026-04-05T22:59:59.999Z = 2026-04-05 23:59:59.999 BST -> 2025/26 (2025-04-06..2026-04-05)
    expect(ukTaxYearDateWindow(new Date("2026-04-05T22:59:59.999Z"))).toEqual({
      taxYear: "2025/26",
      startDate: "2025-04-06",
      endDate: "2026-04-05",
      startUtc: new Date("2025-04-05T23:00:00.000Z"),
      endUtc: new Date("2026-04-05T23:00:00.000Z"),
    });

    // Hand-worked: 2026-04-05T23:00:00.000Z = 2026-04-06 00:00:00.000 BST -> 2026/27 (2026-04-06..2027-04-05)
    expect(ukTaxYearDateWindow(new Date("2026-04-05T23:00:00.000Z"))).toEqual({
      taxYear: "2026/27",
      startDate: "2026-04-06",
      endDate: "2027-04-05",
      startUtc: new Date("2026-04-05T23:00:00.000Z"),
      endUtc: new Date("2027-04-05T23:00:00.000Z"),
    });
  });
});

describe("londonDayStart", () => {
  it("is midnight UTC in winter (GMT)", () => {
    expect(londonDayStart(new Date("2026-12-19T23:59:00.000Z"))).toEqual(
      new Date("2026-12-19T00:00:00.000Z"),
    );
  });

  it("is 23:00 UTC the day before in summer (BST), and 23:30 UTC is already the next day", () => {
    // 2026-07-10T23:30Z is 00:30 on 11 July in London, so the day began at 2026-07-10T23:00Z.
    expect(londonDayStart(new Date("2026-07-10T23:30:00.000Z"))).toEqual(
      new Date("2026-07-10T23:00:00.000Z"),
    );
    expect(londonDayStart(new Date("2026-07-10T22:30:00.000Z"))).toEqual(
      new Date("2026-07-09T23:00:00.000Z"),
    );
  });
});
