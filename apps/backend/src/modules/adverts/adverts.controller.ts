import type { AdvertReportResponse, AdvertResponse, SaveAdvertRequest } from "@flump/api-contract";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { BetaAdminGuard } from "../../beta/beta-admin.guard";
import { AdvertsService } from "./adverts.service";

/** The advert that brought the caller to their account. */
@Controller("advert")
@UseGuards(AuthGuard)
export class AdvertController {
  constructor(
    @Inject(AdvertsService)
    private readonly adverts: Pick<AdvertsService, "get" | "save" | "remove">,
  ) {}

  @Get()
  @HttpCode(200)
  get(@Req() req: AuthenticatedRequest): Promise<AdvertResponse> {
    return this.adverts.get(req.user.id);
  }

  @Put()
  @HttpCode(200)
  save(@Req() req: AuthenticatedRequest, @Body() body: SaveAdvertRequest): Promise<AdvertResponse> {
    return this.adverts.save(req.user.id, body);
  }

  @Delete()
  @HttpCode(200)
  remove(@Req() req: AuthenticatedRequest): Promise<AdvertResponse> {
    return this.adverts.remove(req.user.id);
  }
}

/** What each advert brought, admin only (the 404 of an unknown route for anyone else). */
@Controller("beta/admin/adverts")
@UseGuards(AuthGuard, BetaAdminGuard)
export class AdvertReportController {
  constructor(@Inject(AdvertsService) private readonly adverts: Pick<AdvertsService, "report">) {}

  @Get()
  @HttpCode(200)
  report(): Promise<AdvertReportResponse> {
    return this.adverts.report();
  }
}
