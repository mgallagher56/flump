import { Module } from "@nestjs/common";
import { FeatureAdminService } from "./feature-admin.service";
import { FeatureStatesService } from "./feature-states.service";
import { FeaturesAdminController } from "./features-admin.controller";
import { FeaturesController, FeaturesPublicController } from "./features.controller";

/**
 * Rollout flags (owner choice 12 Dec 2026). The gate is registered as an app-wide interceptor in
 * PlatformModule, so this module exports it with the service it reads.
 */
@Module({
  controllers: [FeaturesController, FeaturesPublicController, FeaturesAdminController],
  providers: [FeatureStatesService, FeatureAdminService],
  exports: [FeatureStatesService],
})
export class FeaturesModule {}
