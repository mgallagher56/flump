import { Module } from "@nestjs/common";
import { FeatureStatesService } from "./feature-states.service";
import { FeaturesController } from "./features.controller";

/**
 * Rollout flags (owner choice 12 Dec 2026). The gate is registered as an app-wide interceptor in
 * AppModule, so this module exports it with the service it reads.
 */
@Module({
  controllers: [FeaturesController],
  providers: [FeatureStatesService],
  exports: [FeatureStatesService],
})
export class FeaturesModule {}
