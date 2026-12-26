import { Module } from "@nestjs/common";
import { BetaAdminGuard } from "../../beta/beta-admin.guard";
import { AdvertController, AdvertReportController } from "./adverts.controller";
import { AdvertsService } from "./adverts.service";

/** Which advert brought each person to their account. */
@Module({
  controllers: [AdvertController, AdvertReportController],
  providers: [AdvertsService, BetaAdminGuard],
})
export class AdvertsModule {}
