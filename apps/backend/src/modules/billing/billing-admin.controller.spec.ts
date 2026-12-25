import "reflect-metadata";
import { randomBytes } from "node:crypto";
import { GUARDS_METADATA, HTTP_CODE_METADATA } from "@nestjs/common/constants";
import { describe, expect, it, vi } from "vite-plus/test";
import { AuthGuard } from "../../auth/auth.guard";
import { RecentLoginGuard } from "../../auth/recent-login";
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
    expect(
      Reflect.getMetadata(HTTP_CODE_METADATA, BillingAdminController.prototype.getAdminPlus),
    ).toBe(200);
  });

  it("needs a recent sign-in to change the switch, and not to read it", () => {
    const { getAdminPlus, setAdminPlus } = BillingAdminController.prototype;
    expect(Reflect.getMetadata(GUARDS_METADATA, setAdminPlus)).toEqual([RecentLoginGuard]);
    expect(Reflect.getMetadata(GUARDS_METADATA, getAdminPlus)).toBeUndefined();
  });

  it("passes only the authenticated caller id and body.enabled to BillingAdminService", async () => {
    const callerId = `user_${randomBytes(6).toString("hex")}`;
    const expected = {
      enabled: true,
      entitlements: { plus: true, until: null, source: "manual" as const, shared: false },
    };
    const setManualPlus = vi.fn(async () => expected);
    const getManualPlus = vi.fn(async () => expected);
    const controller = new BillingAdminController({ getManualPlus, setManualPlus });

    const result = await controller.setAdminPlus({ user: { id: callerId } }, { enabled: true });

    expect(setManualPlus).toHaveBeenCalledTimes(1);
    expect(setManualPlus).toHaveBeenCalledWith(callerId, true);
    expect(getManualPlus).not.toHaveBeenCalled();
    expect(result).toEqual(expected);
  });

  it("reads the switch for the authenticated caller only on GET", async () => {
    const callerId = `user_${randomBytes(6).toString("hex")}`;
    const expected = {
      enabled: true,
      entitlements: { plus: true, until: null, source: "stripe" as const, shared: false },
    };
    const getManualPlus = vi.fn(async () => expected);
    const setManualPlus = vi.fn(async () => expected);
    const controller = new BillingAdminController({ getManualPlus, setManualPlus });

    const result = await controller.getAdminPlus({ user: { id: callerId } });

    expect(getManualPlus).toHaveBeenCalledWith(callerId);
    expect(setManualPlus).not.toHaveBeenCalled();
    expect(result).toEqual(expected);
  });
});
