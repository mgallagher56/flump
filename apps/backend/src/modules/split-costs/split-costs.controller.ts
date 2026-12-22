import type {
  AddSplitCostRequest,
  AddSplitPaymentRequest,
  CreateSplitGroupRequest,
  LeaveSplitGroupRequest,
  LeaveSplitGroupResponse,
  RestoreSplitCostRequest,
  SplitActivityResponse,
  SplitCostResponse,
  SplitGroupListResponse,
  SplitGroupResponse,
  SplitLinkResponse,
  SplitPaymentResponse,
  SplitPersonRequest,
  SplitPersonResponse,
  SplitRemovedResponse,
  TurnOnSplitLinkRequest,
  UpdateSplitCostRequest,
  UpdateSplitGroupRequest,
  UpdateSplitPersonRequest,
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
import { SplitCostsService } from "./split-costs.service";

/**
 * Split costs: groups, their people, costs and payments. Every route is for signed-in people, and
 * the service answers only for groups the caller is in.
 */
@Controller("split-groups")
@UseGuards(AuthGuard)
export class SplitCostsController {
  constructor(private readonly splitCosts: SplitCostsService) {}

  @Get()
  @HttpCode(200)
  list(@Req() req: AuthenticatedRequest): Promise<SplitGroupListResponse> {
    return this.splitCosts.list(req.user.id);
  }

  @Post()
  @HttpCode(201)
  create(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateSplitGroupRequest,
  ): Promise<SplitGroupResponse> {
    return this.splitCosts.create(req.user.id, body);
  }

  @Get(":id")
  @HttpCode(200)
  async getGroup(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<SplitGroupResponse> {
    const result = await this.splitCosts.get(req.user.id, id);
    setEtag(res, result.updatedAt);
    return result;
  }

  @Patch(":id")
  @HttpCode(200)
  async updateGroup(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: UpdateSplitGroupRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<SplitGroupResponse> {
    const result = await this.splitCosts.updateGroup(
      req.user.id,
      id,
      body,
      expectedVersion(ifMatch),
    );
    setEtag(res, result.updatedAt);
    return result;
  }

  @Post(":id/leave")
  @HttpCode(200)
  leave(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: LeaveSplitGroupRequest,
  ): Promise<LeaveSplitGroupResponse> {
    return this.splitCosts.leave(req.user.id, id, body);
  }

  @Get(":id/activity")
  @HttpCode(200)
  activity(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<SplitActivityResponse> {
    return this.splitCosts.activity(req.user.id, id);
  }

  @Post(":id/people")
  @HttpCode(201)
  addPerson(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: SplitPersonRequest,
  ): Promise<SplitPersonResponse> {
    return this.splitCosts.addPerson(req.user.id, id, body);
  }

  @Patch(":id/people/:personId")
  @HttpCode(200)
  async updatePerson(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("personId", new ParseUUIDPipe()) personId: string,
    @Body() body: UpdateSplitPersonRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<SplitPersonResponse> {
    const result = await this.splitCosts.updatePerson(
      req.user.id,
      id,
      personId,
      body,
      expectedVersion(ifMatch),
    );
    setEtag(res, result.person.updatedAt);
    return result;
  }

  @Delete(":id/people/:personId")
  @HttpCode(200)
  removePerson(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("personId", new ParseUUIDPipe()) personId: string,
  ): Promise<SplitRemovedResponse> {
    return this.splitCosts.removePerson(req.user.id, id, personId);
  }

  @Delete(":id/people/:personId/access")
  @HttpCode(200)
  async endAccess(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("personId", new ParseUUIDPipe()) personId: string,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<SplitPersonResponse> {
    const result = await this.splitCosts.endAccess(
      req.user.id,
      id,
      personId,
      expectedVersion(ifMatch),
    );
    setEtag(res, result.person.updatedAt);
    return result;
  }

  @Get(":id/link")
  @HttpCode(200)
  getLink(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<SplitLinkResponse> {
    return this.splitCosts.getLink(req.user.id, id);
  }

  @Post(":id/link")
  @HttpCode(200)
  turnOnLink(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() _body: TurnOnSplitLinkRequest,
  ): Promise<SplitLinkResponse> {
    return this.splitCosts.turnOnLink(req.user.id, id);
  }

  @Delete(":id/link")
  @HttpCode(200)
  turnOffLink(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<SplitLinkResponse> {
    return this.splitCosts.turnOffLink(req.user.id, id);
  }

  @Post(":id/costs")
  @HttpCode(201)
  addCost(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: AddSplitCostRequest,
  ): Promise<SplitCostResponse> {
    return this.splitCosts.addCost(req.user.id, id, body);
  }

  @Patch(":id/costs/:costId")
  @HttpCode(200)
  async updateCost(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("costId", new ParseUUIDPipe()) costId: string,
    @Body() body: UpdateSplitCostRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<SplitCostResponse> {
    const result = await this.splitCosts.updateCost(
      req.user.id,
      id,
      costId,
      body,
      expectedVersion(ifMatch),
    );
    setEtag(res, result.cost.updatedAt);
    return result;
  }

  @Delete(":id/costs/:costId")
  @HttpCode(200)
  deleteCost(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("costId", new ParseUUIDPipe()) costId: string,
  ): Promise<SplitRemovedResponse> {
    return this.splitCosts.deleteCost(req.user.id, id, costId);
  }

  @Post(":id/costs/:costId/restore")
  @HttpCode(200)
  restoreCost(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("costId", new ParseUUIDPipe()) costId: string,
    @Body() _body: RestoreSplitCostRequest,
  ): Promise<SplitCostResponse> {
    return this.splitCosts.restoreCost(req.user.id, id, costId);
  }

  @Post(":id/payments")
  @HttpCode(201)
  addPayment(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: AddSplitPaymentRequest,
  ): Promise<SplitPaymentResponse> {
    return this.splitCosts.addPayment(req.user.id, id, body);
  }

  @Delete(":id/payments/:paymentId")
  @HttpCode(200)
  deletePayment(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("paymentId", new ParseUUIDPipe()) paymentId: string,
  ): Promise<SplitRemovedResponse> {
    return this.splitCosts.deletePayment(req.user.id, id, paymentId);
  }
}
