import "reflect-metadata";
import { randomBytes } from "node:crypto";
import { BadRequestException, Logger } from "@nestjs/common";
import { of } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ContractShadowInterceptor } from "../../src/contract/contract-shadow.interceptor";
import { FLUMP_ROUTES } from "../../src/product/api-routes";
import { RateLimitStore } from "../../src/security/rate-limit.store";
import {
  ACCOUNT_CREATE_PAYLOADS,
  ACCOUNT_UPDATE_PAYLOADS,
  BUDGET_CATEGORY_PAYLOAD,
  BUDGET_CREATE_PAYLOAD,
  BUDGET_UPDATE_PAYLOAD,
  ONBOARDING_ACCOUNTS,
  ONBOARDING_BUDGET_ENTRIES,
  ONBOARDING_COMPLETE,
  ONBOARDING_PROFILE,
} from "./web-payloads";

/**
 * E21 phase 2: with CONTRACT_MODE=enforce and the default groups, every payload apps/web sends
 * must still reach the handler (schemas are strict since BE-09, so each payload must be exactly
 * what the contract lists, including the fields it accepts and ignores). Complements the real
 * Postgres replay in web-mutations.contract.spec.ts, which needs TEST_DATABASE_URL.
 */
const ID = "6f1c1f3e-9d6e-4c0e-9f43-0a1b2c3d4e5f";

const passes = (method: string, path: string, body: unknown, params: object = {}) => {
  const next = { handle: vi.fn(() => of("handled")) };
  const req = { method, route: { path }, params, query: {}, body };
  const context = { getType: () => "http", switchToHttp: () => ({ getRequest: () => req }) };
  new ContractShadowInterceptor(new RateLimitStore(), FLUMP_ROUTES).intercept(
    context as never,
    next,
  );
  return next.handle.mock.calls.length === 1;
};

describe("web payloads in enforce mode", () => {
  beforeEach(() => {
    process.env.CONTRACT_MODE = "enforce";
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    delete process.env.CONTRACT_MODE;
    delete process.env.CONTRACT_ENFORCE_GROUPS;
    vi.restoreAllMocks();
  });

  it("accepts onboarding, account and budget payloads", () => {
    for (const body of [ONBOARDING_PROFILE, ONBOARDING_COMPLETE]) {
      expect(passes("PATCH", "/user-profile", body)).toBe(true);
    }
    for (const body of [...ONBOARDING_ACCOUNTS, ...Object.values(ACCOUNT_CREATE_PAYLOADS)]) {
      expect(passes("POST", "/accounts", body)).toBe(true);
    }
    for (const body of Object.values(ACCOUNT_UPDATE_PAYLOADS)) {
      expect(passes("PATCH", "/accounts/:id", body, { id: ID })).toBe(true);
      expect(passes("PUT", "/accounts/:id", body, { id: ID })).toBe(true);
    }
    for (const body of [...ONBOARDING_BUDGET_ENTRIES, BUDGET_CREATE_PAYLOAD]) {
      expect(passes("POST", "/budget-entries", body)).toBe(true);
    }
    expect(passes("PATCH", "/budget-entries/:id", BUDGET_UPDATE_PAYLOAD, { id: ID })).toBe(true);
    expect(passes("POST", "/budget-entries/categories", BUDGET_CATEGORY_PAYLOAD)).toBe(true);
  });

  it("accepts the MCP token create payloads the card sends (30, 90 or 365 days)", () => {
    for (const expiryDays of [30, 90, 365]) {
      expect(passes("POST", "/mcp-tokens", { name: "Claude", expiryDays })).toBe(true);
    }
    expect(() => passes("POST", "/mcp-tokens", { name: "Claude", expiryDays: null })).toThrow();
  });

  it("accepts the tax bulk copy payload web sends once the tax group is enforced", () => {
    const capped = [{ id: ID, endDate: "2026-04-05" }];
    expect(passes("POST", "/tax-records/bulk", { records: [], capPreviousRecordIds: capped })).toBe(
      true,
    );
    expect(() =>
      passes("POST", "/tax-records/bulk", { records: [], capPreviousRecordIds: [ID] }),
    ).toThrow();
    delete process.env.CONTRACT_ENFORCE_GROUPS;
  });

  it("refuses PATCH /user-profile with a profile field whose column slice 9 dropped", () => {
    const retired: Record<string, unknown> = {
      hasBuyToLet: true,
      buyToLetCount: 1,
      buyToLetPropertyValue: 165_000,
      buyToLetMonthlyRental: 875,
      buyToLetMortgageBalance: 92_000,
      buyToLetMortgageRate: 5.1,
      buyToLetMortgageType: "interest-only",
      monthlySavingsTarget: 300,
      savingsAllocationMode: "per_account",
      savingsDefaultInterestRate: 4.25,
      dashboardWidgetSizes: { accounts: "wide" },
      dashboardWidgetConfig: {},
    };
    // Accepted and ignored for one release (part two); that release has happened.
    for (const [key, value] of Object.entries(retired)) {
      expect(() => passes("PATCH", "/user-profile", { [key]: value }), key).toThrow(
        BadRequestException,
      );
    }
    expect(() => passes("PATCH", "/user-profile", { annualSalary: 41_000 })).not.toThrow();
  });

  it("refuses PATCH /user-profile with displayName or hasSecondIncome now the one-release grace is over (system audit slice 9 part three)", () => {
    // Their only reader was the deleted mobile app. Accepted and ignored for one release after
    // PR 827; that release has happened.
    const retired: Record<string, unknown> = { displayName: "Sam Taylor", hasSecondIncome: true };
    for (const [key, value] of Object.entries(retired)) {
      expect(() => passes("PATCH", "/user-profile", { [key]: value }), key).toThrow(
        BadRequestException,
      );
    }
    expect(() =>
      passes("PATCH", "/user-profile", { secondIncomeMonthly: 400, annualSalary: 41_000 }),
    ).not.toThrow();
  });

  it("rejects a malformed id on an enforced route", () => {
    expect(() => passes("PATCH", "/accounts/:id", { balance: 1 }, { id: "nope" })).toThrow();
  });

  it("accepts POST /beta/admin/plus with boolean enabled and rejects an unknown userId key", () => {
    expect(passes("POST", "/beta/admin/plus", { enabled: true })).toBe(true);
    expect(passes("POST", "/beta/admin/plus", { enabled: false })).toBe(true);
    const otherUserId = `user_${randomBytes(6).toString("hex")}`;
    expect(() =>
      passes("POST", "/beta/admin/plus", { enabled: true, userId: otherUserId }),
    ).toThrow(BadRequestException);
  });
});
