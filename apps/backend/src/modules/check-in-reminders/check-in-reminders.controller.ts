import type { CheckInRemindersResponse } from "@flump/api-contract";
import { Body, Controller, Get, HttpCode, Inject, Post, Put, Req, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import type { AuthenticatedRequest } from "../../auth/authenticated-request";
import { CheckInRemindersService } from "./check-in-reminders.service";

/** The Settings switch for check-in reminder emails: signed-in WorkOS sessions only. */
@Controller("check-in-reminders")
@UseGuards(AuthGuard)
export class CheckInRemindersController {
  constructor(
    @Inject(CheckInRemindersService)
    private readonly reminders: Pick<CheckInRemindersService, "get" | "update">,
  ) {}

  @Get()
  @HttpCode(200)
  get(@Req() req: AuthenticatedRequest): Promise<CheckInRemindersResponse> {
    return this.reminders.get(req.user.id);
  }

  @Put()
  @HttpCode(200)
  update(
    @Req() req: AuthenticatedRequest,
    @Body() body: unknown,
  ): Promise<CheckInRemindersResponse> {
    return this.reminders.update(req.user.id, body);
  }
}

/**
 * The reminder email's unsubscribe, with no sign-in: the web app's /email/unsubscribe posts the
 * link's token here. Always 204, matched or not. Public routes sit under the per-address ceiling
 * (IpRateLimitGuard); the token is never logged.
 */
@Controller("check-in-reminders/unsubscribe")
export class CheckInRemindersUnsubscribeController {
  constructor(
    @Inject(CheckInRemindersService)
    private readonly reminders: Pick<CheckInRemindersService, "unsubscribe">,
  ) {}

  @Post()
  @HttpCode(204)
  async unsubscribe(@Body() body: unknown): Promise<void> {
    await this.reminders.unsubscribe(body);
  }
}
