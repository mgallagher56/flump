import "reflect-metadata";
import { GUARDS_METADATA, HTTP_CODE_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { describe, expect, it, vi } from "vite-plus/test";
import { AuthGuard } from "../../auth/auth.guard";
import { RecentLoginGuard } from "../../auth/recent-login";
import { BetaAdminGuard } from "../../beta/beta-admin.guard";
import { RATE_LIMIT_CLASS } from "../../security/rate-limit.decorator";
import { LegalNoticesAdminController } from "./legal-notices-admin.controller";

describe("LegalNoticesAdminController", () => {
  it("guards POST /beta/admin/legal-notices with AuthGuard then BetaAdminGuard, the write limit and 200", () => {
    const rawGuards: unknown = Reflect.getMetadata(GUARDS_METADATA, LegalNoticesAdminController);
    expect(rawGuards).toEqual([AuthGuard, BetaAdminGuard]);
    expect(Reflect.getMetadata(PATH_METADATA, LegalNoticesAdminController)).toBe(
      "beta/admin/legal-notices",
    );
    expect(Reflect.getMetadata(RATE_LIMIT_CLASS, LegalNoticesAdminController)).toBe("write");
    expect(
      Reflect.getMetadata(HTTP_CODE_METADATA, LegalNoticesAdminController.prototype.send),
    ).toBe(200);
  });

  it("needs a recent sign-in to send", () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, LegalNoticesAdminController.prototype.send),
    ).toEqual([RecentLoginGuard]);
  });

  it("hands the body to the service unchanged and returns its answer", async () => {
    const answer = {
      document: "terms" as const,
      version: "0.2",
      effectiveFrom: "2026-12-25",
      summary: "x",
      mailConfigured: true,
      dryRun: true,
      pending: 3,
      sent: 0,
      skipped: 0,
      failed: 0,
      remaining: 3,
    };
    const run = vi.fn(async () => answer);
    const body = { document: "terms", dryRun: true };
    await expect(new LegalNoticesAdminController({ run }).send(body)).resolves.toBe(answer);
    expect(run).toHaveBeenCalledWith(body);
  });
});
