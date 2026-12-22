import type {
  BusinessCostRemovedResponse,
  BusinessCostResponse,
  BusinessOverviewResponse,
  BusinessResponse,
  SaveBusinessCostRequest,
  SaveBusinessRequest,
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
import { BusinessService } from "./business.service";

/** What a person's company pays for. Every call is about the caller's own business only. */
@Controller()
@UseGuards(AuthGuard)
export class BusinessController {
  constructor(private readonly business: BusinessService) {}

  @Get("business")
  @HttpCode(200)
  get(@Req() req: AuthenticatedRequest): Promise<BusinessOverviewResponse> {
    return this.business.get(req.user.id);
  }

  @Put("business")
  @HttpCode(200)
  async save(
    @Req() req: AuthenticatedRequest,
    @Body() body: SaveBusinessRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<BusinessResponse> {
    const result = await this.business.save(req.user.id, body, expectedVersion(ifMatch));
    setEtag(res, result.business.updatedAt);
    return result;
  }

  @Post("business/costs")
  @HttpCode(201)
  addCost(
    @Req() req: AuthenticatedRequest,
    @Body() body: SaveBusinessCostRequest,
  ): Promise<BusinessCostResponse> {
    return this.business.addCost(req.user.id, body);
  }

  @Patch("business/costs/:id")
  @HttpCode(200)
  async updateCost(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: SaveBusinessCostRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<BusinessCostResponse> {
    const result = await this.business.updateCost(req.user.id, id, body, expectedVersion(ifMatch));
    setEtag(res, result.cost.updatedAt);
    return result;
  }

  @Delete("business/costs/:id")
  @HttpCode(200)
  @RateLimit("destructive")
  deleteCost(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<BusinessCostRemovedResponse> {
    return this.business.deleteCost(req.user.id, id);
  }
}
