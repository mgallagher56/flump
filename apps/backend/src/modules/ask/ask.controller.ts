import type { AskResponse, AskStatusResponse } from "@flump/api-contract";
import { Body, Controller, Get, HttpCode, Post, Put, Req, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { RateLimit } from "../../security/rate-limit.decorator";
import { AskService } from "./ask.service";

/**
 * In-app AI questions. Behind the AuthGuard, which takes signed-in WorkOS sessions only, so an AI
 * connection token (Connect AI) is refused with 401: a model never asks another model about the
 * person. POST /ask is behind the `ask` flag (FeatureGateInterceptor); the status and turning
 * answers off are not, so the way out stays open.
 */
@Controller()
@UseGuards(AuthGuard)
export class AskController {
  constructor(private readonly ask: AskService) {}

  @Post("ask")
  @HttpCode(200)
  @RateLimit("askQuestion")
  askQuestion(@Req() req: AuthenticatedRequest, @Body() body: unknown): Promise<AskResponse> {
    return this.ask.ask(req.user.id, body);
  }

  @Get("ask/status")
  @HttpCode(200)
  status(@Req() req: AuthenticatedRequest): Promise<AskStatusResponse> {
    return this.ask.status(req.user.id);
  }

  @Put("me/ask-consent")
  @HttpCode(200)
  setConsent(@Req() req: AuthenticatedRequest, @Body() body: unknown): Promise<AskStatusResponse> {
    return this.ask.setConsent(req.user.id, body);
  }
}
