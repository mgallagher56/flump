import { Module } from "@nestjs/common";
import { FeaturesModule } from "../../features/features.module";
import { ExchangeRatesController } from "./exchange-rates.controller";
import { ExchangeRatesService } from "./exchange-rates.service";
import { FrankfurterClient, RATES_SOURCE } from "./frankfurter.client";

/** The world's exchange rates by day: public figures, with nothing about a person. */
@Module({
  imports: [FeaturesModule],
  controllers: [ExchangeRatesController],
  providers: [
    ExchangeRatesService,
    { provide: RATES_SOURCE, useFactory: () => new FrankfurterClient() },
  ],
  exports: [ExchangeRatesService],
})
export class ExchangeRatesModule {}
