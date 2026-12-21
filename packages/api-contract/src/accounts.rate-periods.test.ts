import { describe, expect, it } from "vite-plus/test";
import { MAX_RATE_PERIODS, RatePeriods, UpdateAccountRequest } from "./domains/accounts.js";

const period = (startDate: string, endDate: string, ratePct = 4.5) => ({
  startDate,
  endDate,
  ratePct,
});

const messageFor = (periods: Array<ReturnType<typeof period>>): string | undefined =>
  RatePeriods.safeParse(periods).error?.issues[0]?.message;

describe("RatePeriods", () => {
  it("accepts periods that follow on without sharing a day", () => {
    const periods = [period("2026-04-01", "2026-09-30"), period("2026-10-01", "2027-03-31", 5.1)];
    expect(RatePeriods.parse(periods)).toEqual(periods);
  });

  it("refuses a date that is not on the calendar", () => {
    expect(messageFor([period("2026-02-30", "2026-03-31")])).toBe(
      "must be a valid YYYY-MM-DD date",
    );
  });

  it("refuses a period that ends before it starts", () => {
    expect(messageFor([period("2026-09-30", "2026-04-01")])).toBe(
      "a period's start date must be on or before its end date",
    );
  });

  it("refuses periods that share a day", () => {
    expect(
      messageFor([period("2026-04-01", "2026-09-30"), period("2026-09-30", "2027-03-31")]),
    ).toBe("two periods may not share a day");
  });

  it("refuses more than the most periods allowed", () => {
    const many = Array.from({ length: MAX_RATE_PERIODS + 1 }, (_, i) =>
      period(`${2000 + i}-01-01`, `${2000 + i}-01-31`),
    );
    expect(RatePeriods.safeParse(many).success).toBe(false);
  });

  it("lets an account update clear the periods with null", () => {
    expect(UpdateAccountRequest.parse({ ratePeriods: null }).ratePeriods).toBeNull();
  });
});
