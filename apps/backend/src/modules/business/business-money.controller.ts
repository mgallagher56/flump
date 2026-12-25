import type {
  BusinessDateRemovedResponse,
  BusinessDateResponse,
  BusinessMoneyInRemovedResponse,
  BusinessMoneyInResponse,
  BusinessResponse,
  SaveBusinessBalanceRequest,
  SaveBusinessDateRequest,
  SaveBusinessMoneyInRequest,
} from "@flump/api-contract";
import {
  Body,
  Controller,
  Delete,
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
import { BusinessMoneyService } from "./business-money.service";

/** A business's deadlines, money in and balance. Every call is about the caller's own business only. */
@Controller()
@UseGuards(AuthGuard)
export class BusinessMoneyController {
  constructor(private readonly money: BusinessMoneyService) {}

  @Put("business/balance")
  @HttpCode(200)
  async saveBalance(
    @Req() req: AuthenticatedRequest,
    @Body() body: SaveBusinessBalanceRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<BusinessResponse> {
    const result = await this.money.saveBalance(req.user.id, body, expectedVersion(ifMatch));
    setEtag(res, result.business.updatedAt);
    return result;
  }

  @Post("business/dates")
  @HttpCode(201)
  addDate(
    @Req() req: AuthenticatedRequest,
    @Body() body: SaveBusinessDateRequest,
  ): Promise<BusinessDateResponse> {
    return this.money.addDate(req.user.id, body);
  }

  @Patch("business/dates/:id")
  @HttpCode(200)
  async updateDate(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: SaveBusinessDateRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<BusinessDateResponse> {
    const result = await this.money.updateDate(req.user.id, id, body, expectedVersion(ifMatch));
    setEtag(res, result.date.updatedAt);
    return result;
  }

  @Delete("business/dates/:id")
  @HttpCode(200)
  @RateLimit("destructive")
  deleteDate(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<BusinessDateRemovedResponse> {
    return this.money.deleteDate(req.user.id, id);
  }

  @Post("business/money-in")
  @HttpCode(201)
  addMoneyIn(
    @Req() req: AuthenticatedRequest,
    @Body() body: SaveBusinessMoneyInRequest,
  ): Promise<BusinessMoneyInResponse> {
    return this.money.addMoneyIn(req.user.id, body);
  }

  @Patch("business/money-in/:id")
  @HttpCode(200)
  async updateMoneyIn(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: SaveBusinessMoneyInRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<BusinessMoneyInResponse> {
    const result = await this.money.updateMoneyIn(req.user.id, id, body, expectedVersion(ifMatch));
    setEtag(res, result.moneyIn.updatedAt);
    return result;
  }

  @Delete("business/money-in/:id")
  @HttpCode(200)
  @RateLimit("destructive")
  deleteMoneyIn(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<BusinessMoneyInRemovedResponse> {
    return this.money.deleteMoneyIn(req.user.id, id);
  }
}
