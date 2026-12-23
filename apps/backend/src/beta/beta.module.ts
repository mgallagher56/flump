import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { BetaMember } from "../entities/beta-member.entity";
import { IdentityModule } from "../identity/identity.module";
import { BetaAdminGuard } from "./beta-admin.guard";
import { BetaInvitesService } from "./beta-invites.service";
import { BetaPeopleService } from "./beta-people.service";
import { BetaAdminController, BetaInvitesController } from "./beta.controller";

/**
 * Invite links for the invite-only beta: redeeming and the admin routes. The membership read every
 * request makes is one clause of the AuthGate's statement (AuthGateService, profile module).
 */
@Module({
  imports: [TypeOrmModule.forFeature([BetaMember]), IdentityModule],
  controllers: [BetaInvitesController, BetaAdminController],
  providers: [BetaPeopleService, BetaInvitesService, BetaAdminGuard],
  // The feedback inbox sits behind the same admin gate and shows senders' emails the same way.
  exports: [BetaPeopleService, BetaAdminGuard, BetaInvitesService],
})
export class BetaModule {}
