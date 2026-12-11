import { Module } from "@nestjs/common";
import { BetaModule } from "../beta/beta.module";
import { FeedbackAdminController } from "./feedback-admin.controller";
import { FeedbackController } from "./feedback.controller";
import { FeedbackService } from "./feedback.service";

/**
 * "Send feedback": a signed-in person's note (POST /feedback) and the owner's inbox under
 * /beta/admin/feedback, behind the same admin gate as the beta invites.
 */
@Module({
  imports: [BetaModule],
  controllers: [FeedbackController, FeedbackAdminController],
  providers: [FeedbackService],
})
export class FeedbackModule {}
