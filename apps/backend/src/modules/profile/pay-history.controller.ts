import type {
  CreatePayHistoryRequest,
  PayHistoryListResponse,
  UpdatePayHistoryRequest,
} from "@flump/api-contract";
import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { expectedVersion, setEtag } from "../../contract/etag";
import { RateLimit } from "../../security/rate-limit.decorator";
import { PayHistoryService } from "./pay-history.service";

/** What the person was paid over time: list, add earlier pay, put a row right, remove one. */
@Controller()
@UseGuards(AuthGuard)
export class PayHistoryController {
  constructor(private readonly payHistory: PayHistoryService) {}

  @Get("user-profile/pay-history")
  @HttpCode(200)
  list(@Req() req: AuthenticatedRequest): Promise<PayHistoryListResponse> {
    return this.payHistory.list(req.user.id);
  }

  @Post("user-profile/pay-history")
  @HttpCode(201)
  create(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreatePayHistoryRequest,
  ): Promise<PayHistoryListResponse> {
    return this.payHistory.create(req.user.id, body);
  }

  @Patch("user-profile/pay-history/:id")
  @HttpCode(200)
  async update(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: UpdatePayHistoryRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<PayHistoryListResponse> {
    const list = await this.payHistory.update(req.user.id, id, body, expectedVersion(ifMatch));
    setEtag(res, list.entries.find((entry) => entry.id === id)?.updatedAt);
    return list;
  }

  @Delete("user-profile/pay-history/:id")
  @HttpCode(200)
  @RateLimit("destructive")
  remove(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<PayHistoryListResponse> {
    return this.payHistory.remove(req.user.id, id);
  }
}
