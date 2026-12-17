import "reflect-metadata";
import { randomBytes } from "node:crypto";
import { GUARDS_METADATA, HTTP_CODE_METADATA } from "@nestjs/common/constants";
import { describe, expect, it, vi } from "vite-plus/test";
import { AuthGuard } from "../../auth/auth.guard";
import { BetaAdminGuard } from "../../beta/beta-admin.guard";
import { RATE_LIMIT_CLASS } from "../../security/rate-limit.decorator";
import { BillingAdminController } from "./billing-admin.controller";

describe("BillingAdminController", () => {
  it("guards POST /beta/admin/plus with AuthGuard, BetaAdminGuard, write rate limit, and 200 status", () => {
    const rawGuards: unknown = Reflect.getMetadata(GUARDS_METADATA, BillingAdminController);
    const guards = Array.isArray(rawGuards) ? rawGuards : [];
    expect(guards).toEqual([AuthGuard, BetaAdminGuard]);
    expect(Reflect.getMetadata(RATE_LIMIT_CLASS, BillingAdminController)).toBe("write");
    expect(
      Reflect.getMetadata(HTTP_CODE_METADATA, BillingAdminController.prototype.setAdminPlus),
    ).toBe(200);
  });

  it("passes only the authenticated caller id and body.enabled to BillingAdminService", async () => {
    const callerId = `user_${randomBytes(6).toString("hex")}`;
    const expected = { plus: true, until: null, source: "manual" as const };
    const setManualPlus = vi.fn(async () => expected);
    const controller = new BillingAdminController({ setManualPlus });

    const result = await controller.setAdminPlus({ user: { id: callerId } }, { enabled: true });

    expect(setManualPlus).toHaveBeenCalledTimes(1);
    expect(setManualPlus).toHaveBeenCalledWith(callerId, true);
    expect(result).toEqual(expected);
  });
});
