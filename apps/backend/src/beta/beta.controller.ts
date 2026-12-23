import type { BetaAdminStatusResponse } from "@flump/api-contract";
import { Controller, Get, HttpCode, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../auth/auth.guard";
import { RateLimit } from "../security/rate-limit.decorator";
import { BetaAdminGuard } from "./beta-admin.guard";

/** Whether the caller is an admin: `BETA_ADMIN_USER_IDS` only, the 404 of an unknown route otherwise. */
@Controller("beta/admin")
@RateLimit("write")
@UseGuards(AuthGuard, BetaAdminGuard)
export class BetaAdminController {
  @Get()
  @HttpCode(200)
  status(): BetaAdminStatusResponse {
    return { admin: true };
  }
}
