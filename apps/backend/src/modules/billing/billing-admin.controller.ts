import type { EntitlementsResponse, SetAdminPlusRequest } from "@flump/api-contract";
import { Body, Controller, HttpCode, Inject, Post, Req, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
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
    private readonly billingAdmin: Pick<BillingAdminService, "setManualPlus">,
  ) {}

  @Post()
  @HttpCode(200)
  setAdminPlus(
    @Req() req: Pick<AuthenticatedRequest, "user">,
    @Body() body: SetAdminPlusRequest,
  ): Promise<EntitlementsResponse> {
    return this.billingAdmin.setManualPlus(req.user.id, body.enabled);
  }
}
