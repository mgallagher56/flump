import type { ExchangeRatesResponse } from "@flump/api-contract";
import { Controller, Get, HttpCode, Param, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../../auth/auth.guard";
import { ExchangeRatesService } from "./exchange-rates.service";

/** Average exchange rates for a day, the same for everyone: a start for a cost paid abroad. */
@Controller("exchange-rates")
@UseGuards(AuthGuard)
export class ExchangeRatesController {
  constructor(private readonly exchangeRates: ExchangeRatesService) {}

  @Get(":date")
  @HttpCode(200)
  rates(@Param("date") date: string): Promise<ExchangeRatesResponse> {
    return this.exchangeRates.ratesFor(date);
  }
}
