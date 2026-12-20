import { Module } from "@nestjs/common";
import { FeaturesModule } from "../../features/features.module";
import { IdentityModule } from "../../identity/identity.module";
import { MailModule } from "../../mail/mail.module";
import { CheckInReminderScheduler } from "./check-in-reminder.scheduler";
import {
  CHECK_IN_REMINDER_CLOCK,
  CheckInReminderSender,
  systemCheckInReminderClock,
} from "./check-in-reminder.sender";
import {
  CheckInRemindersController,
  CheckInRemindersUnsubscribeController,
} from "./check-in-reminders.controller";
import { CheckInRemindersService } from "./check-in-reminders.service";

/** Monthly check-in reminder emails (E30 PR3): the switch, the unsubscribe and the scheduler. */
@Module({
  imports: [IdentityModule, MailModule, FeaturesModule],
  controllers: [CheckInRemindersController, CheckInRemindersUnsubscribeController],
  providers: [
    CheckInRemindersService,
    CheckInReminderSender,
    CheckInReminderScheduler,
    { provide: CHECK_IN_REMINDER_CLOCK, useValue: systemCheckInReminderClock },
  ],
})
export class CheckInRemindersModule {}
