import type {
  DiscardWorkTimerResponse,
  StartWorkTimerRequest,
  StopWorkTimerRequest,
  StopWorkTimerResponse,
  WorkTimerResponse,
} from "@flump/api-contract";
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
import { WorkTimerService } from "./work-timer.service";

/** The work timer: read the running timer, start one, stop it (saving the time) or discard it. */
@Controller()
@UseGuards(AuthGuard)
export class WorkTimerController {
  constructor(private readonly timers: WorkTimerService) {}

  @Get("work-timer")
  @HttpCode(200)
  get(@Req() req: AuthenticatedRequest): Promise<WorkTimerResponse> {
    return this.timers.get(req.user.id);
  }

  @Post("work-timer")
  @HttpCode(201)
  start(
    @Req() req: AuthenticatedRequest,
    @Body() body: StartWorkTimerRequest,
  ): Promise<WorkTimerResponse> {
    return this.timers.start(req.user.id, body);
  }

  @Post("work-timer/stop")
  @HttpCode(200)
  stop(
    @Req() req: AuthenticatedRequest,
    @Body() body: StopWorkTimerRequest,
  ): Promise<StopWorkTimerResponse> {
    return this.timers.stop(req.user.id, body);
  }

  @Delete("work-timer/:id")
  @HttpCode(200)
  @RateLimit("destructive")
  discard(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<DiscardWorkTimerResponse> {
    return this.timers.discard(req.user.id, id);
  }
}
