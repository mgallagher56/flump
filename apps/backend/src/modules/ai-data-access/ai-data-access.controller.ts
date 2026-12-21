import type { AiDataAccessResponse } from "@flump/api-contract";
import { Body, Controller, Get, Headers, HttpCode, Put, Req, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { expectedVersion, setEtag } from "../../contract/etag";
import { RateLimit } from "../../security/rate-limit.decorator";
import { AiDataAccessService } from "./ai-data-access.service";

/**
 * AI data access (owner, 20 Dec 2026). Behind the AuthGuard, which takes signed-in WorkOS sessions
 * only, so an AI connection token is refused with 401: an AI can never read or widen its own
 * access. No rollout flag, so a person can always see and narrow what AI reads.
 */
@Controller()
@UseGuards(AuthGuard)
export class AiDataAccessController {
  constructor(private readonly access: AiDataAccessService) {}

  @Get("ai-data-access")
  @HttpCode(200)
  async get(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<AiDataAccessResponse> {
    const body = await this.access.get(req.user.id);
    setEtag(res, body.updatedAt ?? undefined);
    return body;
  }

  @Put("ai-data-access")
  @HttpCode(200)
  // Named, not left to the method default, so the limit stays if the defaults change: the same
  // "write" class as the other settings saves (profile, Ask consent).
  @RateLimit("write")
  async update(
    @Req() req: AuthenticatedRequest,
    @Body() body: unknown,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<AiDataAccessResponse> {
    const saved = await this.access.update(req.user.id, body, expectedVersion(ifMatch));
    setEtag(res, saved.updatedAt ?? undefined);
    return saved;
  }
}
