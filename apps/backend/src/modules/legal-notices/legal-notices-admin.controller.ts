import type { SendLegalNoticesResponse } from "@flump/api-contract";
import { Body, Controller, HttpCode, Inject, Post, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import { RecentLoginGuard } from "../../auth/recent-login";
import { BetaAdminGuard } from "../../beta/beta-admin.guard";
import { RateLimit } from "../../security/rate-limit.decorator";
import { LegalNoticesService } from "./legal-notices.service";

/**
 * Legal change emails, admin only (`BETA_ADMIN_USER_IDS`; the 404 of an unknown route for anyone
 * else, as the other beta admin routes). `dryRun` counts; a real send emails one batch.
 */
@Controller("beta/admin/legal-notices")
@RateLimit("write")
@UseGuards(AuthGuard, BetaAdminGuard)
export class LegalNoticesAdminController {
  constructor(
    @Inject(LegalNoticesService)
    private readonly notices: Pick<LegalNoticesService, "run">,
  ) {}

  @Post()
  @HttpCode(200)
  @UseGuards(RecentLoginGuard)
  send(@Body() body: unknown): Promise<SendLegalNoticesResponse> {
    return this.notices.run(body);
  }
}
