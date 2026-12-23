import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity/identity.module";
import { BetaAdminGuard } from "./beta-admin.guard";
import { BetaPeopleService } from "./beta-people.service";
import { BetaAdminController } from "./beta.controller";

/** The admin gate, and people's names and email addresses for the admin pages. */
@Module({
  imports: [IdentityModule],
  controllers: [BetaAdminController],
  providers: [BetaPeopleService, BetaAdminGuard],
  exports: [BetaPeopleService, BetaAdminGuard],
})
export class BetaModule {}
