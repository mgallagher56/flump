import type {
  BusinessDoneResponse,
  BusinessInvitationPreviewResponse,
  BusinessInvitationTokenRequest,
  BusinessPersonRemovedResponse,
  BusinessPersonResponse,
  CloseBusinessRequest,
  CreateBusinessInvitationResponse,
  SaveBusinessPersonRequest,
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
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { RecentLoginGuard } from "../../auth/recent-login";
import { expectedVersion, setEtag } from "../../contract/etag";
import { RateLimit } from "../../security/rate-limit.decorator";
import { BusinessPeopleService } from "./business-people.service";

@Controller("business")
@UseGuards(AuthGuard)
export class BusinessPeopleController {
  constructor(private readonly people: BusinessPeopleService) {}

  @Post("people")
  @HttpCode(201)
  addPerson(
    @Req() req: AuthenticatedRequest,
    @Body() body: SaveBusinessPersonRequest,
  ): Promise<BusinessPersonResponse> {
    return this.people.add(req.user.id, body);
  }

  @Patch("people/:id")
  @HttpCode(200)
  async updatePerson(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: SaveBusinessPersonRequest,
    @Headers("if-match") ifMatch?: string,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<BusinessPersonResponse> {
    const result = await this.people.update(req.user.id, id, body, expectedVersion(ifMatch));
    setEtag(res, result.person.updatedAt);
    return result;
  }

  @Delete("people/:id")
  @HttpCode(200)
  @RateLimit("destructive")
  removePerson(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<BusinessPersonRemovedResponse> {
    return this.people.remove(req.user.id, id);
  }

  @Post("people/:id/invitation")
  @HttpCode(201)
  @UseGuards(RecentLoginGuard)
  @RateLimit("businessInviteCreate")
  createInvitation(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<CreateBusinessInvitationResponse> {
    return this.people.createInvitation(req.user.id, id);
  }

  @Delete("people/:id/invitation")
  @HttpCode(200)
  cancelInvitation(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<BusinessDoneResponse> {
    return this.people.cancelInvitation(req.user.id, id);
  }

  @Post("people/:id/hand-over")
  @HttpCode(200)
  @UseGuards(RecentLoginGuard)
  @RateLimit("destructive")
  handOver(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<BusinessDoneResponse> {
    return this.people.handOver(req.user.id, id);
  }

  @Post("invitations/preview")
  @HttpCode(200)
  @RateLimit("businessInviteAccept")
  previewInvitation(
    @Req() req: AuthenticatedRequest,
    @Body() body: BusinessInvitationTokenRequest,
  ): Promise<BusinessInvitationPreviewResponse> {
    return this.people.previewInvitation(req.user.id, body?.token);
  }

  @Post("invitations/accept")
  @HttpCode(200)
  @RateLimit("businessInviteAccept")
  acceptInvitation(
    @Req() req: AuthenticatedRequest,
    @Body() body: BusinessInvitationTokenRequest,
  ): Promise<BusinessDoneResponse> {
    return this.people.acceptInvitation(req.user.id, body?.token);
  }

  @Post("leave")
  @HttpCode(200)
  leave(@Req() req: AuthenticatedRequest): Promise<BusinessDoneResponse> {
    return this.people.leave(req.user.id);
  }

  @Post("close")
  @HttpCode(200)
  @UseGuards(RecentLoginGuard)
  @RateLimit("destructive")
  close(
    @Req() req: AuthenticatedRequest,
    @Body() body: CloseBusinessRequest,
  ): Promise<BusinessDoneResponse> {
    return this.people.close(req.user.id, body.name);
  }
}
