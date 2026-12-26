import { describe, expect, it } from "vite-plus/test";
import {
  CreateBalanceChangeRequest,
  CreateCheckInChangeRequest,
  UpdateBalanceChangeRequest,
} from "./snapshots.js";

describe("a month-end value an agent proposes", () => {
  const added = {
    accountId: "3f0e0c5e-7a55-4c1b-9d8c-0a1b2c3d4e5f",
    month: "2026-11",
    value: 1200.5,
  };

  it("is an account, a month and an amount, each of them needed", () => {
    expect(CreateBalanceChangeRequest.parse(added)).toEqual(added);
    for (const key of Object.keys(added)) {
      const rest = Object.fromEntries(Object.entries(added).filter(([field]) => field !== key));
      expect(CreateBalanceChangeRequest.safeParse(rest).success).toBe(false);
    }
  });

  it("changes the amount only, never the account or the month", () => {
    expect(UpdateBalanceChangeRequest.parse({ value: 900 })).toEqual({ value: 900 });
    expect(UpdateBalanceChangeRequest.safeParse({}).success).toBe(false);
    expect(UpdateBalanceChangeRequest.safeParse({ value: 900, month: "2026-10" }).success).toBe(
      false,
    );
  });
});

describe("a check-in an agent proposes to finish", () => {
  it("is a month and nothing else", () => {
    expect(CreateCheckInChangeRequest.parse({ month: "2026-11" })).toEqual({ month: "2026-11" });
    for (const refused of [{}, { month: "2026-13" }, { month: "2026-11", completedAt: "now" }]) {
      expect(CreateCheckInChangeRequest.safeParse(refused).success).toBe(false);
    }
  });
});
