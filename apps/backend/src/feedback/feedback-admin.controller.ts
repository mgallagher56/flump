import type {
  BetaAdminDeleteResponse,
  FeedbackListQuery,
  FeedbackReportDto,
  FeedbackReportListResponse,
  UpdateFeedbackReportRequest,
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
  Query,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { AuthGuard } from "../auth/auth.guard";
import { BetaAdminGuard } from "../beta/beta-admin.guard";
import { expectedVersion, setEtag } from "../contract/etag";
import { RateLimit } from "../security/rate-limit.decorator";
import { FeedbackService } from "./feedback.service";

/** The owner's inbox: `BETA_ADMIN_USER_IDS` only, the 404 of an unknown route for anyone else. */
@Controller("beta/admin/feedback")
@RateLimit("write")
@UseGuards(AuthGuard, BetaAdminGuard)
export class FeedbackAdminController {
  constructor(private readonly feedback: FeedbackService) {}

  @Get()
  @HttpCode(200)
  list(@Query() query: FeedbackListQuery): Promise<FeedbackReportListResponse> {
    return this.feedback.list(query);
  }

  /** `If-Match` with the report's ETag (its `updatedAt`): 412 when it changed since. */
  @Patch(":id")
  @HttpCode(200)
  async update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: UpdateFeedbackReportRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<FeedbackReportDto> {
    const report = await this.feedback.update(id, body, expectedVersion(ifMatch));
    setEtag(res, report.updatedAt);
    return report;
  }

  @Delete(":id")
  @HttpCode(200)
  remove(@Param("id", new ParseUUIDPipe()) id: string): Promise<BetaAdminDeleteResponse> {
    return this.feedback.remove(id);
  }
}
