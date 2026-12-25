import type { AdminPlusResponse, SetAdminPlusRequest } from "@flump/api-contract";
import { Body, Controller, Get, HttpCode, Inject, Post, Req, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { RecentLoginGuard } from "../../auth/recent-login";
import { BetaAdminGuard } from "../../beta/beta-admin.guard";
import { RateLimit } from "../../security/rate-limit.decorator";
import { BillingAdminService } from "./billing-admin.service";

/**
 * Admin-only manual Flump Plus switch for the caller's own account (`BETA_ADMIN_USER_IDS` only,
 * 404 of an unknown route for anyone else).
 */
@Controller("beta/admin/plus")
@RateLimit("write")
@UseGuards(AuthGuard, BetaAdminGuard)
export class BillingAdminController {
  constructor(
    @Inject(BillingAdminService)
    private readonly billingAdmin: Pick<BillingAdminService, "getManualPlus" | "setManualPlus">,
  ) {}

  @Get()
  @HttpCode(200)
  getAdminPlus(@Req() req: Pick<AuthenticatedRequest, "user">): Promise<AdminPlusResponse> {
    return this.billingAdmin.getManualPlus(req.user.id);
  }

  @Post()
  @HttpCode(200)
  @UseGuards(RecentLoginGuard)
  setAdminPlus(
    @Req() req: Pick<AuthenticatedRequest, "user">,
    @Body() body: SetAdminPlusRequest,
  ): Promise<AdminPlusResponse> {
    return this.billingAdmin.setManualPlus(req.user.id, body.enabled);
  }
}
