import { EXCHANGE_RATE_CURRENCIES } from "@flump/api-contract";
import { z } from "zod";
import { readCapped } from "../../common/read-capped";
import { daysBefore, NEAR_ENOUGH_DAYS } from "./rate-days";

export const RATES_SOURCE = Symbol("RATES_SOURCE");

/** Frankfurter's API v2 (https://frankfurter.dev): free, with no account or key. */
const FRANKFURTER_URL = "https://api.frankfurter.dev/v2/rates";

/** Somebody is filling in a form, and can type the rate instead. */
const REQUEST_TIMEOUT_MS = 4000;
/** A real answer is about 3 KB. */
export const MAX_BYTES = 65_536;

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

/** How much of each currency one euro bought on a day. */
export type DayRates = Record<string, number>;

export interface RatesSource {
  /** The latest rates published by a day ("YYYY-MM-DD"). Throws when there are none to be had. */
  ratesOn(day: string): Promise<DayRates>;
}

/** What went wrong, by kind or status only. */
export class RatesSourceError extends Error {
  override readonly name = "RatesSourceError";
}

/** The euro is what the others are measured in, so it is not asked for. */
const QUOTES = EXCHANGE_RATE_CURRENCIES.filter((code) => code !== "EUR");

/** One row a currency. Anything else Frankfurter sends with it is dropped. */
const Rows = z
  .array(
    z.object({
      date: z.iso.date(),
      base: z.literal("EUR"),
      quote: z.string(),
      rate: z.number().positive(),
    }),
  )
  .min(1);

/**
 * Frankfurter over plain fetch. It is sent a day and the list of currencies, the same list every
 * time, and nothing about anybody: not who asked, their group, their currency or an amount.
 */
export class FrankfurterClient implements RatesSource {
  constructor(private readonly fetchFn: Fetch = (input, init) => fetch(input, init)) {}

  async ratesOn(day: string): Promise<DayRates> {
    const query = new URLSearchParams({
      date: day,
      base: "EUR",
      quotes: QUOTES.join(),
    });
    let body: unknown;
    try {
      const res = await this.fetchFn(`${FRANKFURTER_URL}?${query}`, {
        headers: { Accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!res.ok) {
        await res.body?.cancel().catch(() => undefined);
        throw new RatesSourceError(`status ${res.status}`);
      }
      const text = await readCapped(res.body, MAX_BYTES);
      if (text === null) {
        throw new RatesSourceError("answer too long");
      }
      body = JSON.parse(text);
    } catch (error) {
      throw error instanceof RatesSourceError ? error : new RatesSourceError("no answer");
    }
    const rows = Rows.safeParse(body);
    if (!rows.success) {
      throw new RatesSourceError("unexpected answer");
    }
    const known = new Set<string>(QUOTES);
    // Frankfurter dates its rates with the day asked for, also at a weekend or on a bank holiday (seen
    // on 23 December 2026). One dated a little earlier would still do; a later one never would.
    const oldest = daysBefore(day, NEAR_ENOUGH_DAYS);
    const rates: DayRates = {};
    for (const { date, quote, rate } of rows.data) {
      if (known.has(quote) && date >= oldest && date <= day) {
        rates[quote] = rate;
      }
    }
    if (Object.keys(rates).length === 0) {
      throw new RatesSourceError("no rates for the day");
    }
    return { ...rates, EUR: 1 };
  }
}
