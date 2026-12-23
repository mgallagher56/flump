import { Module } from "@nestjs/common";
import type { MiddlewareConsumer, NestModule } from "@nestjs/common";
import { FeaturesModule } from "../../features/features.module";
import { ExchangeRatesModule } from "../exchange-rates/exchange-rates.module";
import { PrivacyModule } from "../privacy/privacy.module";
import { HouseholdGateMiddleware } from "./household-gate.middleware";
import { HouseholdController } from "./household.controller";
import { HouseholdService } from "./household.service";

/**
 * Households for couples (E34 C3), behind the household switch (config/household-gate.ts). The
 * routes are always registered; HouseholdGateMiddleware makes them answer like unknown routes while
 * the switch is off. Erasure and export of household rows live in the privacy module.
 */
@Module({
  imports: [ExchangeRatesModule, FeaturesModule, PrivacyModule],
  controllers: [HouseholdController],
  providers: [HouseholdService],
})
export class HouseholdModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(HouseholdGateMiddleware).forRoutes(HouseholdController);
  }
}
