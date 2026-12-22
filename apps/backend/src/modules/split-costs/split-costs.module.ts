import { Module } from "@nestjs/common";
import { SplitCostsController } from "./split-costs.controller";
import { SplitCostsService } from "./split-costs.service";

/** Split costs. Erasure and export of its rows live in the privacy module. */
@Module({ controllers: [SplitCostsController], providers: [SplitCostsService] })
export class SplitCostsModule {}
