import { AI_QUESTIONS_PER_MONTH } from "@flump/business-details";
import { ForbiddenException } from "@nestjs/common";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { caught } from "../testing/caught";
import {
  FREE_AI_QUESTIONS_PER_MONTH,
  FREE_INVOICES_PER_MONTH,
  FREE_RECEIPTS_PER_TAX_YEAR,
  FREE_SAVED_PLANS,
  PlanService,
  PLUS_AI_QUESTIONS_PER_MONTH,
} from "./plan.service";

function makeService(options: {
  plusFlagOn: boolean;
  grants?: Array<{
    source: string;
    plan: string;
    status: string;
    current_period_end: Date | null;
    provider_ref?: string;
    paid_by_other?: boolean;
    place_ends_at?: Date | null;
  }>;
  count?: number;
  existingReceiptOnRecord?: boolean;
}) {
  const query = vi.fn(async (sql: string) => {
    if (sql.includes("entitlement_grants")) {
      return (options.grants ?? []).map((g) => ({
        provider_ref: "ref_1",
        paid_by_other: false,
        place_ends_at: null,
        ...g,
      }));
    }
    if (sql.includes('SELECT 1 AS "found"')) {
      return options.existingReceiptOnRecord ? [{ found: 1 }] : [];
    }
    return [{ n: options.count ?? 0 }];
  });
  const features = {
    isEnabled: vi.fn(async () => options.plusFlagOn),
  };
  return { service: new PlanService({ query }, features), query, features };
}

const checkSavedPlans = (options: Parameters<typeof makeService>[0], plans: number) => {
  const { service, query } = makeService(options);
  return service.assertSavedPlansWithinLimit("user_1", plans, { query });
};

describe("PlanService", () => {
  const now = new Date("2026-07-10T10:00:00.000Z");

  it("reports entitlements truthfully even when the plus rollout flag is off", async () => {
    const end = new Date("2026-08-01T00:00:00.000Z");
    const { service, query } = makeService({
      plusFlagOn: false,
      grants: [{ source: "stripe", plan: "annual", status: "active", current_period_end: end }],
    });
    expect(await service.getEntitlement("user_1", now)).toEqual({
      plus: true,
      until: end.toISOString(),
      source: "stripe",
      shared: false,
    });
    expect(query).toHaveBeenCalledWith(expect.stringContaining("entitlement_grants"), ["user_1"]);
  });

  describe("a beta admin's own manual grant counts only while they are an admin", () => {
    const adminId = "user_admin";
    const otherAdminId = "user_other_admin";
    const adminGrant = {
      source: "manual",
      plan: "manual",
      status: "active",
      current_period_end: null,
      provider_ref: `admin:${adminId}`,
    };

    afterEach(() => vi.unstubAllEnvs());

    it("keeps Plus for a user still in BETA_ADMIN_USER_IDS", async () => {
      vi.stubEnv("BETA_ADMIN_USER_IDS", `${otherAdminId}, ${adminId}`);
      const { service } = makeService({ plusFlagOn: true, grants: [adminGrant] });
      expect(await service.getEntitlement(adminId, now)).toEqual({
        plus: true,
        until: null,
        source: "manual",
        shared: false,
      });
    });

    it("gives no Plus once the user is removed from BETA_ADMIN_USER_IDS", async () => {
      vi.stubEnv("BETA_ADMIN_USER_IDS", otherAdminId);
      const { service } = makeService({ plusFlagOn: true, grants: [adminGrant] });
      expect(await service.getEntitlement(adminId, now)).toEqual({
        plus: false,
        until: null,
        source: null,
        shared: false,
      });
    });

    it("still counts the user's other grants when the admin grant is ignored", async () => {
      vi.stubEnv("BETA_ADMIN_USER_IDS", "");
      const end = new Date("2026-08-01T00:00:00.000Z");
      const { service } = makeService({
        plusFlagOn: true,
        grants: [
          adminGrant,
          { source: "stripe", plan: "annual", status: "active", current_period_end: end },
        ],
      });
      expect(await service.getEntitlement(adminId, now)).toEqual({
        plus: true,
        until: end.toISOString(),
        source: "stripe",
        shared: false,
      });
    });

    it("keeps another manual grant (not the admin ref) for a non-admin", async () => {
      vi.stubEnv("BETA_ADMIN_USER_IDS", otherAdminId);
      const { service } = makeService({
        plusFlagOn: true,
        grants: [{ ...adminGrant, provider_ref: "owner:gift-2026" }],
      });
      expect(await service.getEntitlement(adminId, now)).toEqual({
        plus: true,
        until: null,
        source: "manual",
        shared: false,
      });
    });

    it("keeps a non-manual grant whose ref happens to equal the admin ref", async () => {
      vi.stubEnv("BETA_ADMIN_USER_IDS", otherAdminId);
      const { service } = makeService({
        plusFlagOn: true,
        grants: [{ ...adminGrant, source: "stripe" }],
      });
      expect(await service.getEntitlement(adminId, now)).toEqual({
        plus: true,
        until: null,
        source: "stripe",
        shared: false,
      });
    });

    it("keeps a manual grant carrying another user's admin ref", async () => {
      vi.stubEnv("BETA_ADMIN_USER_IDS", otherAdminId);
      const { service } = makeService({
        plusFlagOn: true,
        grants: [{ ...adminGrant, provider_ref: `admin:${otherAdminId}` }],
      });
      expect(await service.getEntitlement(adminId, now)).toEqual({
        plus: true,
        until: null,
        source: "manual",
        shared: false,
      });
    });
  });

  it("denies Plus when an active subscription grant has null current_period_end", async () => {
    const { service } = makeService({
      plusFlagOn: true,
      grants: [{ source: "stripe", plan: "monthly", status: "active", current_period_end: null }],
    });
    expect(await service.getEntitlement("user_1", now)).toEqual({
      plus: false,
      until: null,
      source: null,
      shared: false,
    });
  });

  it("requirePlus allows when plus flag is off, allows Plus users, and blocks non-Plus users with 403 plus_required", async () => {
    const off = makeService({ plusFlagOn: false });
    await expect(off.service.requirePlus("user_1", now)).resolves.toBeUndefined();
    expect(off.features.isEnabled).toHaveBeenCalledWith("plus", "user_1");
    expect(off.query).not.toHaveBeenCalled();

    const paid = makeService({
      plusFlagOn: true,
      grants: [{ source: "manual", plan: "manual", status: "active", current_period_end: null }],
    });
    await expect(paid.service.requirePlus("user_1", now)).resolves.toBeUndefined();

    const free = makeService({ plusFlagOn: true, grants: [] });
    const err = await caught(free.service.requirePlus("user_1", now), ForbiddenException);
    expect(err.getResponse()).toEqual({
      code: "plus_required",
      message: "Flump Plus is needed for this feature.",
    });
  });

  it("gives AI questions 3 a month on the free plan and 30 with Plus, and 30 to all before plus is enforced", async () => {
    expect([FREE_AI_QUESTIONS_PER_MONTH, PLUS_AI_QUESTIONS_PER_MONTH]).toEqual([3, 30]);
    // Enforced from the one home the terms of use quote (terms 0.4), not a copy of its own.
    expect({ free: FREE_AI_QUESTIONS_PER_MONTH, plus: PLUS_AI_QUESTIONS_PER_MONTH }).toEqual(
      AI_QUESTIONS_PER_MONTH,
    );
    const end = new Date("2026-08-01T00:00:00.000Z");
    const paidGrant = {
      source: "stripe",
      plan: "annual",
      status: "active",
      current_period_end: end,
    };
    const free = makeService({ plusFlagOn: true });
    expect(await free.service.allowance("user_1", "ai_questions_per_month", now)).toBe(3);
    const paid = makeService({ plusFlagOn: true, grants: [paidGrant] });
    expect(await paid.service.allowance("user_1", "ai_questions_per_month", now)).toBe(30);
    // Not enforced: testers get the Plus allowance without any grant, and no grant is read.
    const testers = makeService({ plusFlagOn: false });
    expect(await testers.service.allowance("user_1", "ai_questions_per_month", now)).toBe(30);
    expect(testers.query).not.toHaveBeenCalled();
  });

  it("enforces 3 invoices per London month at the exact boundary", async () => {
    // 2 issued -> allowed (below 3)
    const below = makeService({ plusFlagOn: true, count: FREE_INVOICES_PER_MONTH - 1 });
    await expect(
      below.service.assertWithinLimit("user_1", "invoices_per_month", { now }),
    ).resolves.toBeUndefined();
    expect(below.query).toHaveBeenCalledWith(expect.stringContaining('FROM "invoices"'), [
      "user_1",
      new Date("2026-06-30T23:00:00.000Z"),
      new Date("2026-07-31T23:00:00.000Z"),
      "2026-07-01",
      "2026-07-31",
    ]);

    // 3 issued -> blocked
    const atLimit = makeService({ plusFlagOn: true, count: FREE_INVOICES_PER_MONTH });
    const err = await caught(
      atLimit.service.assertWithinLimit("user_1", "invoices_per_month", { now }),
      ForbiddenException,
    );
    expect(err.getResponse()).toEqual({
      code: "plan_limit_reached",
      limit: "invoices_per_month",
      message: "Free plan limit reached: you can issue up to 3 invoices each month.",
    });

    // Plus flag off -> allowed even at 3+
    const flagOff = makeService({ plusFlagOn: false, count: 10 });
    await expect(
      flagOff.service.assertWithinLimit("user_1", "invoices_per_month", { now }),
    ).resolves.toBeUndefined();

    // Paid user -> allowed even at 10
    const paid = makeService({
      plusFlagOn: true,
      grants: [
        {
          source: "stripe",
          plan: "annual",
          status: "active",
          current_period_end: new Date("2099-01-01T00:00:00.000Z"),
        },
      ],
      count: 10,
    });
    await expect(
      paid.service.assertWithinLimit("user_1", "invoices_per_month", { now }),
    ).resolves.toBeUndefined();
  });

  it("enforces 20 receipts per UK tax year by attachment time and allows replacing an existing receipt", async () => {
    const below = makeService({ plusFlagOn: true, count: FREE_RECEIPTS_PER_TAX_YEAR - 1 });
    await expect(
      below.service.assertWithinLimit("user_1", "receipts_per_tax_year", {
        now,
        receiptOn: "rec-1",
      }),
    ).resolves.toBeUndefined();
    expect(below.query).toHaveBeenCalledWith(expect.stringContaining('"receipt_attached_at"'), [
      "user_1",
      new Date("2026-04-05T23:00:00.000Z"),
      new Date("2027-04-05T23:00:00.000Z"),
    ]);

    const atLimit = makeService({ plusFlagOn: true, count: FREE_RECEIPTS_PER_TAX_YEAR });
    const err = await caught(
      atLimit.service.assertWithinLimit("user_1", "receipts_per_tax_year", {
        now,
        receiptOn: "rec-1",
      }),
      ForbiddenException,
    );
    expect(err.getResponse()).toEqual({
      code: "plan_limit_reached",
      limit: "receipts_per_tax_year",
      message: "Free plan limit reached: you can attach up to 20 receipts in a tax year.",
    });

    // Replacing a receipt on a record that already has one is always allowed
    const replacing = makeService({
      plusFlagOn: true,
      count: FREE_RECEIPTS_PER_TAX_YEAR,
      existingReceiptOnRecord: true,
    });
    await expect(
      replacing.service.assertWithinLimit("user_1", "receipts_per_tax_year", {
        now,
        receiptOn: "rec-1",
      }),
    ).resolves.toBeUndefined();
    expect(replacing.query).toHaveBeenCalledWith(expect.stringContaining('SELECT 1 AS "found"'), [
      "rec-1",
      "user_1",
    ]);
  });

  it("skips existing-receipt check when receiptOn is omitted and treats empty count rows as zero", async () => {
    const query = vi.fn(async (_sql: string) => []);
    const features = {
      isEnabled: vi.fn(async () => true),
    };
    const service = new PlanService({ query }, features);

    await expect(
      service.assertWithinLimit("user_1", "receipts_per_tax_year", { now }),
    ).resolves.toBeUndefined();
    expect(query.mock.calls.some(([sql]) => String(sql).includes('SELECT 1 AS "found"'))).toBe(
      false,
    );

    await expect(
      service.assertWithinLimit("user_1", "invoices_per_month", { now }),
    ).resolves.toBeUndefined();
  });

  describe("saved plans", () => {
    const until = new Date("2099-01-01T00:00:00.000Z");
    const PAID = [
      { source: "stripe", plan: "annual", status: "active", current_period_end: until },
    ];

    it("refuses a save that leaves more than one on the free plan, naming no limit kind", async () => {
      expect(FREE_SAVED_PLANS).toBe(1);
      await expect(checkSavedPlans({ plusFlagOn: true }, 1)).resolves.toBeUndefined();
      const error = await caught(checkSavedPlans({ plusFlagOn: true }, 2), ForbiddenException);
      expect(error.getResponse()).toEqual({
        code: "plan_limit_reached",
        message: "Free plan limit reached: you can keep up to 1 saved plan.",
      });
    });

    it("refuses nobody with Plus, and nobody while Plus is not enforced", async () => {
      await expect(checkSavedPlans({ plusFlagOn: true, grants: PAID }, 2)).resolves.toBeUndefined();
      await expect(checkSavedPlans({ plusFlagOn: false }, 100)).resolves.toBeUndefined();
    });
  });
});
