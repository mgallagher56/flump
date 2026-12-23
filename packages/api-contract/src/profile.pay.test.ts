// @vitest-environment node
import { API_PAY_FREQUENCIES, PAY_BASES } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import {
  AgentUpdateProfileFinanceRequest,
  CreatePayHoursRequest,
  PayBasis,
  PayFrequency,
  UpdateProfileRequest,
} from "./domains/profile.js";

describe("pay frequency and basis on the wire", () => {
  it("lists the same choices as the engine", () => {
    expect(PayFrequency.options).toEqual([...API_PAY_FREQUENCIES]);
    expect(PayBasis.options).toEqual([...PAY_BASES]);
  });

  it("never names pay twice a month in payFrequency, which an installed app would refuse", () => {
    // The four values the apps already installed know. Adding one here breaks them.
    expect(PayFrequency.options).toEqual(["monthly", "four-weekly", "fortnightly", "weekly"]);
    const twice = { payFrequency: "monthly", paidTwiceAMonth: true };
    expect(UpdateProfileRequest.safeParse(twice).data).toEqual(twice);
    expect(AgentUpdateProfileFinanceRequest.safeParse(twice).data).toEqual(twice);
    expect(UpdateProfileRequest.safeParse({ paidTwiceAMonth: "yes" }).success).toBe(false);
  });

  it("accepts hourly answers and refuses hours outside a week", () => {
    expect(
      UpdateProfileRequest.safeParse({
        payBasis: "hourly",
        payFrequency: "weekly",
        hourlyRate: 12.21,
        usualHoursAWeek: 37.5,
      }).success,
    ).toBe(true);
    expect(UpdateProfileRequest.safeParse({ usualHoursAWeek: 168 }).success).toBe(true);
    expect(UpdateProfileRequest.safeParse({ usualHoursAWeek: 168.01 }).success).toBe(false);
    expect(UpdateProfileRequest.safeParse({ usualHoursAWeek: -1 }).success).toBe(false);
    expect(UpdateProfileRequest.safeParse({ hourlyRate: -0.01 }).success).toBe(false);
    expect(UpdateProfileRequest.safeParse({ payFrequency: "daily" }).success).toBe(false);
  });

  it("lets an agent propose the pay answers", () => {
    expect(
      AgentUpdateProfileFinanceRequest.safeParse({ payBasis: "hourly", hourlyRate: 15 }).success,
    ).toBe(true);
    expect(AgentUpdateProfileFinanceRequest.safeParse({ hourlyRate: -1 }).success).toBe(false);
  });
});

describe("hourly rate limit", () => {
  it("matches the engine and stops at £1,000,000", async () => {
    const { MAX_HOURLY_RATE } = await import("@flump/finance-engine");
    expect(MAX_HOURLY_RATE).toBe(1_000_000);
    expect(UpdateProfileRequest.safeParse({ hourlyRate: 1_000_000 }).success).toBe(true);
    expect(UpdateProfileRequest.safeParse({ hourlyRate: 1_000_000.01 }).success).toBe(false);
  });
});

/** Whether the form's schema, then the agent's, take an amount per pay day. */
const accepts = (payDayAmount: number | null) =>
  [UpdateProfileRequest, AgentUpdateProfileFinanceRequest].map(
    (schema) => schema.safeParse({ payDayAmount }).success,
  );

describe("pay typed per pay day", () => {
  it("matches the engine's limit, and takes null to go back to a yearly salary", async () => {
    const { MAX_PAY_DAY_AMOUNT } = await import("@flump/finance-engine");
    expect(MAX_PAY_DAY_AMOUNT).toBe(100_000_000);
    expect(accepts(100_000_000)).toEqual([true, true]);
    expect(accepts(null)).toEqual([true, true]);
    expect(accepts(100_000_000.01)).toEqual([false, false]);
    expect(accepts(-0.01)).toEqual([false, false]);
  });
});

describe("CreatePayHoursRequest", () => {
  const week = { periodStart: "2026-12-07", periodEnd: "2026-12-13", hours: 37.5 };

  it("takes a week or a month of hours", () => {
    expect(CreatePayHoursRequest.safeParse(week).success).toBe(true);
    expect(
      CreatePayHoursRequest.safeParse({
        periodStart: "2026-12-01",
        periodEnd: "2026-12-31",
        hours: 160,
      }).success,
    ).toBe(true);
  });

  it("refuses an end before the start", () => {
    expect(CreatePayHoursRequest.safeParse({ ...week, periodEnd: "2026-12-06" }).success).toBe(
      false,
    );
    // The same day is a 1-day stretch.
    expect(
      CreatePayHoursRequest.safeParse({ ...week, periodEnd: "2026-12-07", hours: 8 }).success,
    ).toBe(true);
  });

  it("refuses a stretch over 31 days", () => {
    // 1 Dec to 1 Jan is 32 days.
    expect(
      CreatePayHoursRequest.safeParse({
        ...week,
        periodStart: "2026-12-01",
        periodEnd: "2027-01-01",
      }).success,
    ).toBe(false);
  });

  it("refuses more hours than the days hold", () => {
    // 7 days x 24 = 168 hours.
    expect(CreatePayHoursRequest.safeParse({ ...week, hours: 168 }).success).toBe(true);
    expect(CreatePayHoursRequest.safeParse({ ...week, hours: 168.01 }).success).toBe(false);
    expect(CreatePayHoursRequest.safeParse({ ...week, hours: -1 }).success).toBe(false);
    expect(CreatePayHoursRequest.safeParse({ ...week, hours: 1.005 }).success).toBe(false);
  });
});

describe("CreatePayHoursRequest, a stretch that ends before it starts", () => {
  it("is refused on its end date", () => {
    // Zod runs every rule. 0 hours keeps the "more hours than the days hold" rule quiet, so the
    // one answer left is about the dates.
    const issues =
      CreatePayHoursRequest.safeParse({
        periodStart: "2026-12-07",
        periodEnd: "2026-12-06",
        hours: 0,
      }).error?.issues ?? [];
    expect(issues.map((issue) => issue.path)).toEqual([["periodEnd"]]);
  });
});
