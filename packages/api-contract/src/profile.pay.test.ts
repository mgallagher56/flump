// @vitest-environment node
import { PAY_BASES, PAY_FREQUENCIES } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import {
  AgentUpdateProfileFinanceRequest,
  PayBasis,
  PayFrequency,
  UpdateProfileRequest,
} from "./domains/profile.js";

describe("pay frequency and basis on the wire", () => {
  it("lists the same choices as the engine", () => {
    expect(PayFrequency.options).toEqual([...PAY_FREQUENCIES]);
    expect(PayBasis.options).toEqual([...PAY_BASES]);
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
