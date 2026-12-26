import { Module } from "@nestjs/common";
import { BillingCoreModule } from "../../billing/billing-core.module";
import { IdentityModule } from "../../identity/identity.module";
import { MailModule } from "../../mail/mail.module";
import { PlusEmailScheduler } from "./plus-email.scheduler";
import { PLUS_EMAIL_CLOCK, PlusEmailSender, systemPlusEmailClock } from "./plus-email.sender";

@Module({
  imports: [BillingCoreModule, IdentityModule, MailModule],
  providers: [
    PlusEmailSender,
    PlusEmailScheduler,
    { provide: PLUS_EMAIL_CLOCK, useValue: systemPlusEmailClock },
  ],
})
export class PlusEmailsModule {}
