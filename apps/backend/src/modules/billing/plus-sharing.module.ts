import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { BillingCoreModule } from "../../billing/billing-core.module";
import { PlusInvitation } from "../../entities/plus-invitation.entity";
import { PlusMember } from "../../entities/plus-member.entity";
import { PlusSharingController } from "./plus-sharing.controller";
import { PlusSharingService } from "./plus-sharing.service";

/** Flump Plus for two: one person pays for two accounts. */
@Module({
  imports: [TypeOrmModule.forFeature([PlusInvitation, PlusMember]), BillingCoreModule],
  controllers: [PlusSharingController],
  providers: [PlusSharingService],
})
export class PlusSharingModule {}
