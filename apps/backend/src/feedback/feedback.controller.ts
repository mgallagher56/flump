import type { CreateFeedbackRequest, CreateFeedbackResponse } from "@flump/api-contract";
import { Body, Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../auth/auth.guard";
import type { AuthenticatedRequest } from "../auth/authenticated-request";
import { RateLimit } from "../security/rate-limit.decorator";
import { FeedbackService } from "./feedback.service";

/** Sending a note: any signed-in member, strictly rate limited per user (`feedbackSubmit`). */
@Controller("feedback")
@UseGuards(AuthGuard)
export class FeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  /** Never logs the message. */
  @Post()
  @HttpCode(201)
  @RateLimit("feedbackSubmit")
  create(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateFeedbackRequest,
  ): Promise<CreateFeedbackResponse> {
    return this.feedback.create(req.user.id, body);
  }
}
