import { Module } from "@nestjs/common";
import { BetaAdminGuard } from "../../beta/beta-admin.guard";
import { IdentityModule } from "../../identity/identity.module";
import { MailModule } from "../../mail/mail.module";
import { LegalNoticesAdminController } from "./legal-notices-admin.controller";
import {
  LEGAL_NOTICE_CLOCK,
  LegalNoticesService,
  systemLegalNoticeClock,
} from "./legal-notices.service";

/** Legal change emails: the admin route, the sender and Flump's mailer. */
@Module({
  imports: [IdentityModule, MailModule],
  controllers: [LegalNoticesAdminController],
  providers: [
    LegalNoticesService,
    BetaAdminGuard,
    { provide: LEGAL_NOTICE_CLOCK, useValue: systemLegalNoticeClock },
  ],
})
export class LegalNoticesModule {}
