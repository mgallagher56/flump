import { Module } from "@nestjs/common";
import { FeaturesModule } from "../../features/features.module";
import { SplitCostsController } from "./split-costs.controller";
import { SplitCostsService } from "./split-costs.service";
import { SplitLinkJoinController, SplitLinkOpenController } from "./split-links.controller";

/** Split costs. Erasure and export of its rows live in the privacy module. */
@Module({
  imports: [FeaturesModule],
  controllers: [SplitCostsController, SplitLinkOpenController, SplitLinkJoinController],
  providers: [SplitCostsService],
})
export class SplitCostsModule {}
