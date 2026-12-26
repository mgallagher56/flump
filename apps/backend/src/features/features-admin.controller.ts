import type {
  AdminFeatureDto,
  AdminFeatureListResponse,
  DeleteFeatureReviewResponse,
  FeatureReviewDto,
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
  Post,
  Put,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { AuthGuard } from "../auth/auth.guard";
import { RecentLoginGuard } from "../auth/recent-login";
import { BetaAdminGuard } from "../beta/beta-admin.guard";
import { expectedVersion, setEtag } from "../contract/etag";
import { RateLimit } from "../security/rate-limit.decorator";
import { FeatureAdminService } from "./feature-admin.service";

/**
 * The owner's rollout page: `BETA_ADMIN_USER_IDS` only, the 404 of an unknown route for anyone
 * else (as the beta admin routes). An unknown area key is 404 too. The review gate is advisory: the
 * server does not refuse moving an area up without review records (moving down is always allowed).
 */
@Controller("features/admin")
@RateLimit("write")
@UseGuards(AuthGuard, BetaAdminGuard)
export class FeaturesAdminController {
  constructor(private readonly admin: FeatureAdminService) {}

  @Get()
  @HttpCode(200)
  list(): Promise<AdminFeatureListResponse> {
    return this.admin.list();
  }

  /** `If-Match` with the area's ETag (its `updatedAt`): 412 when it changed since. */
  @Put(":key/state")
  @HttpCode(200)
  @UseGuards(RecentLoginGuard)
  async setState(
    @Param("key") key: string,
    @Body() body: unknown,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<AdminFeatureDto> {
    const feature = await this.admin.setState(key, body, expectedVersion(ifMatch));
    setEtag(res, feature.updatedAt ?? undefined);
    return feature;
  }

  @Post(":key/reviews")
  @HttpCode(201)
  @UseGuards(RecentLoginGuard)
  addReview(@Param("key") key: string, @Body() body: unknown): Promise<FeatureReviewDto> {
    return this.admin.addReview(key, body);
  }

  @Delete(":key/reviews/:id")
  @HttpCode(200)
  @UseGuards(RecentLoginGuard)
  removeReview(
    @Param("key") key: string,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<DeleteFeatureReviewResponse> {
    return this.admin.removeReview(key, id);
  }
}
