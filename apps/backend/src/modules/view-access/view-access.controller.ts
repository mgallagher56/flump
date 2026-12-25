import type {
  GiveViewAccessRequest,
  GiveViewAccessResponse,
  PreviewViewAccessRequest,
  UpdateViewAccessRequest,
  ViewAccessDoneResponse,
  ViewAccessDto,
  ViewAccessFiguresDto,
  ViewAccessListResponse,
} from "@flump/api-contract";
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { RecentLoginGuard } from "../../auth/recent-login";
import { RateLimit } from "../../security/rate-limit.decorator";
import { ViewAccessService } from "./view-access.service";

/** View-only access the caller has given. Every route is the caller's own. */
@Controller("view-access")
@UseGuards(AuthGuard)
export class ViewAccessController {
  constructor(private readonly access: ViewAccessService) {}

  @Get()
  @HttpCode(200)
  list(@Req() req: AuthenticatedRequest): Promise<ViewAccessListResponse> {
    return this.access.list(req.user.id);
  }

  /** Never logs the token or the address. */
  @Post()
  @HttpCode(201)
  @UseGuards(RecentLoginGuard)
  @RateLimit("viewAccessGive")
  give(
    @Req() req: AuthenticatedRequest,
    @Body() body: GiveViewAccessRequest,
  ): Promise<GiveViewAccessResponse> {
    return this.access.give(req.user.id, body);
  }

  @Post("preview")
  @HttpCode(200)
  preview(
    @Req() req: AuthenticatedRequest,
    @Body() body: PreviewViewAccessRequest,
  ): Promise<ViewAccessFiguresDto> {
    return this.access.preview(req.user.id, body);
  }

  @Patch(":id")
  @HttpCode(200)
  update(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() body: UpdateViewAccessRequest,
  ): Promise<ViewAccessDto> {
    return this.access.update(req.user, id, body);
  }

  @Post(":id/stop")
  @HttpCode(200)
  stop(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<ViewAccessDoneResponse> {
    return this.access.stop(req.user.id, id);
  }
}
