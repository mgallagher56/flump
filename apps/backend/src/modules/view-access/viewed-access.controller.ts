import type {
  OpenViewAccessRequest,
  OpenViewAccessResponse,
  ViewAccessDoneResponse,
  ViewedAccessListResponse,
  ViewedAccessResponse,
} from "@flump/api-contract";
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { RateLimit } from "../../security/rate-limit.decorator";
import { ViewedAccessService } from "./viewed-access.service";

/**
 * View-only access the caller has been given. There is no route here that changes anything of the
 * giver's, and none takes or returns the giver's id. The AuthGuard takes signed-in sessions alone,
 * so an AI connection of the viewer's cannot reach a client's figures.
 */
@Controller("viewed-access")
@UseGuards(AuthGuard)
export class ViewedAccessController {
  constructor(private readonly viewed: ViewedAccessService) {}

  @Get()
  @HttpCode(200)
  list(@Req() req: AuthenticatedRequest): Promise<ViewedAccessListResponse> {
    return this.viewed.list(req.user.id);
  }

  /** Never logs the token. */
  @Post("open")
  @HttpCode(200)
  @RateLimit("viewAccessOpen")
  open(
    @Req() req: AuthenticatedRequest,
    @Body() body: OpenViewAccessRequest,
  ): Promise<OpenViewAccessResponse> {
    return this.viewed.open(req.user.id, body.token);
  }

  @Get(":id")
  @HttpCode(200)
  look(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<ViewedAccessResponse> {
    return this.viewed.look(req.user.id, id);
  }

  @Post(":id/leave")
  @HttpCode(200)
  leave(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<ViewAccessDoneResponse> {
    return this.viewed.leave(req.user.id, id);
  }
}
