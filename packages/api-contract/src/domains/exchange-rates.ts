import { z } from "zod";
import { Currency, IsoDate } from "../primitives.js";

/** The currencies there are rates for. Bulgaria has used the euro since 1 January 2026. */
export const EXCHANGE_RATE_CURRENCIES = [
  "GBP",
  "EUR",
  "USD",
  "AUD",
  "BRL",
  "CAD",
  "CNY",
  "CZK",
  "DKK",
  "AED",
  "EGP",
  "HKD",
  "HUF",
  "ISK",
  "INR",
  "IDR",
  "ILS",
  "JPY",
  "MYR",
  "MXN",
  "MAD",
  "NZD",
  "NOK",
  "PHP",
  "PLN",
  "RON",
  "SGD",
  "ZAR",
  "KRW",
  "LKR",
  "SEK",
  "CHF",
  "TWD",
  "THB",
  "TRY",
  "VND",
] as const;

/** How far back a rate can be asked for, in days: longer than any trip is written up after. */
export const EXCHANGE_RATE_DAYS = 366;

export const ExchangeRatesParams = z.strictObject({ date: IsoDate });

/**
 * GET /exchange-rates/:date: the exchange rates for a day, so a cost in another currency opens with
 * one filled in. A person can always type their own instead. `rates` is how much of each currency
 * one euro bought, and any two of them give the rate between those currencies (`crossRate` in the
 * finance engine). Null when there are none: the day is too long ago or the source did not answer.
 * They are the latest published by `day`, so a Sunday has Friday's. `day` is before the day asked for
 * when that is still to come, or when only an earlier day's could be had.
 */
export const ExchangeRatesResponse = z.strictObject({
  day: IsoDate.nullable(),
  rates: z.record(Currency, z.number().finite().positive()).nullable(),
});
export type ExchangeRatesResponse = z.infer<typeof ExchangeRatesResponse>;
