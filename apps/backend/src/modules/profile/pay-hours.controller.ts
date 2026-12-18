import type { CreatePayHoursRequest, PayHoursListResponse } from "@flump/api-contract";
import {
  Body,
  Controller,
  Delete,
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
import { PayHoursService } from "./pay-hours.service";

/** The hours log for hourly pay: list, add and remove a week or a month of hours. */
@Controller()
@UseGuards(AuthGuard)
export class PayHoursController {
  constructor(private readonly payHours: PayHoursService) {}

  @Get("user-profile/pay-hours")
  @HttpCode(200)
  list(@Req() req: AuthenticatedRequest): Promise<PayHoursListResponse> {
    return this.payHours.list(req.user.id);
  }

  @Post("user-profile/pay-hours")
  @HttpCode(201)
  create(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreatePayHoursRequest,
  ): Promise<PayHoursListResponse> {
    return this.payHours.create(req.user.id, body);
  }

  @Delete("user-profile/pay-hours/:id")
  @HttpCode(200)
  @RateLimit("destructive")
  remove(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<PayHoursListResponse> {
    return this.payHours.remove(req.user.id, id);
  }
}
