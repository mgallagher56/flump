import { Module } from "@nestjs/common";
import { FeaturesModule } from "../../features/features.module";
import { IdentityModule } from "../../identity/identity.module";
import { MailModule } from "../../mail/mail.module";
import { SecurityModule } from "../../security/security.module";
import { resendContactsConfig } from "./news-emails.config";
import {
  NewsEmailsController,
  NewsEmailsPublicController,
  ResendWebhookController,
} from "./news-emails.controller";
import { NewsEmailsService } from "./news-emails.service";
import { NewsEmailsSync } from "./news-emails.sync";
import { RESEND_CONTACTS, ResendContactsClient } from "./resend-contacts";
import type { ResendContacts } from "./resend-contacts";
import { ResendWebhookService } from "./resend-webhook.service";

/** News and offers by email: the mailing list (docs/audit/plans/email-and-mailing-list.md). */
@Module({
  imports: [FeaturesModule, IdentityModule, MailModule, SecurityModule],
  controllers: [NewsEmailsController, NewsEmailsPublicController, ResendWebhookController],
  providers: [
    {
      provide: RESEND_CONTACTS,
      useFactory: (): ResendContacts | null => {
        const config = resendContactsConfig(process.env);
        return config ? new ResendContactsClient(config) : null;
      },
    },
    NewsEmailsService,
    NewsEmailsSync,
    ResendWebhookService,
  ],
})
export class NewsEmailsModule {}
