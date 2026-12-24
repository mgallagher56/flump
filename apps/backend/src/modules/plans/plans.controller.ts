import type {
  PlanListResponse,
  PlanRemovedResponse,
  PlanResponse,
  SavePlanRequest,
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
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { expectedVersion, setEtag } from "../../contract/etag";
import { RateLimit } from "../../security/rate-limit.decorator";
import { SavedPlansService } from "./saved-plans.service";

@Controller()
@UseGuards(AuthGuard)
export class PlansController {
  constructor(private readonly plans: SavedPlansService) {}

  @Get("plans")
  @HttpCode(200)
  list(@Req() req: AuthenticatedRequest): Promise<PlanListResponse> {
    return this.plans.list(req.user.id);
  }

  @Post("plans")
  @HttpCode(201)
  create(@Req() req: AuthenticatedRequest, @Body() body: SavePlanRequest): Promise<PlanResponse> {
    return this.plans.create(req.user.id, body);
  }

  @Put("plans/:id")
  @HttpCode(200)
  async update(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: SavePlanRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<PlanResponse> {
    const result = await this.plans.update(req.user.id, id, body, expectedVersion(ifMatch));
    setEtag(res, result.plan.updatedAt);
    return result;
  }

  @Delete("plans/:id")
  @HttpCode(200)
  @RateLimit("destructive")
  delete(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<PlanRemovedResponse> {
    return this.plans.delete(req.user.id, id);
  }
}
