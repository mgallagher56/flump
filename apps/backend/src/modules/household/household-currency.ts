import type { ExchangeRatesResponse, HouseholdConversion } from "@flump/api-contract";
import { crossRate, currenciesToConvert, getUkCalendarDate } from "@flump/finance-engine";
import type { HouseholdRates } from "@flump/finance-engine";
import { DEFAULT_CURRENCY } from "@flump/format";
import { ConflictException, ServiceUnavailableException } from "@nestjs/common";
import type { DataSource, EntityManager } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";
import type { ExchangeRatesService } from "../exchange-rates/exchange-rates.service";

/**
 * Households whose two people use different currencies (owner, 22 December 2026, replacing "A
 * household works in one currency" of the same day). Shared accounts, the household net worth and
 * the shared budget are converted into the viewer's own currency at the day's rate. Retirement for two and the Child
 * Benefit comparison work from UK rules, so they stay closed to these two people.
 */

const DifferRow = z.object({ differ: z.boolean() });

/** A figure worked out from UK rules, asked for by two people who use different currencies. */
export const householdCurrenciesDiffer = () =>
  new ConflictException({
    statusCode: 409,
    error: "household_currencies_differ",
    message: "The two people use different currencies. This works only when both live in the UK.",
  });

/** An amount needs converting and there is no recent rate: no figure, never a wrong one. */
export const householdRatesUnavailable = () =>
  new ServiceUnavailableException({
    statusCode: 503,
    error: "household_rates_unavailable",
    message: "Exchange rates are not available. Try again later.",
  });

/** Whether the viewer's household has people in different currencies. False when in none. */
export async function isMixedCurrencyHousehold(
  db: EntityManager | DataSource,
  viewerId: string,
): Promise<boolean> {
  const rows = parseRows(
    "household-currency.differ",
    DifferRow,
    await db.query(
      `SELECT count(DISTINCT COALESCE(NULLIF(p."currency", ''), $2)) > 1 AS "differ"
       FROM "household_members" m
       LEFT JOIN "user_profiles" p ON p."user_id" = m."user_id"
       WHERE m."household_id" = (
         SELECT v."household_id" FROM "household_members" v WHERE v."user_id" = $1
       )`,
      [viewerId, DEFAULT_CURRENCY],
    ),
  );
  return rows[0]?.differ === true;
}

/** The currencies some amounts are kept in, and the viewer's own. */
interface CurrenciesRead {
  kept: ReadonlyArray<string>;
  viewerCurrency: string;
}

/**
 * Reads shared amounts with the rates that turn each into the viewer's currency, and what the
 * answer says about them (`conversion` is null when nothing needs converting, and then no rate is
 * asked for). `rates` is null when a currency has no recent rate: the caller then gives no figure at
 * all, never one that leaves an amount out. Only public rates are
 * read: nothing about either person, their amounts or their currencies goes to the rates' source.
 *
 * Asking for rates can wait seconds on an outside service, so the amounts are read again after it:
 * someone who stopped sharing or left meanwhile is not in the answer (G5).
 */
export async function readWithHouseholdRates<T extends CurrenciesRead>(
  exchangeRates: Pick<ExchangeRatesService, "ratesFor">,
  read: () => Promise<T>,
  now: Date,
): Promise<{ found: T } & RatesFound> {
  const first = await read();
  if (currenciesToConvert(first.kept, first.viewerCurrency).length === 0) {
    return { found: first, ...householdRates(first, null) };
  }
  const answer = await exchangeRates.ratesFor(getUkCalendarDate(now), now);
  const found = await read();
  return { found, ...householdRates(found, answer) };
}

interface RatesFound {
  rates: HouseholdRates | null;
  conversion: HouseholdConversion | null;
}

const NO_RATES: RatesFound = { rates: null, conversion: null };

function householdRates(
  { kept, viewerCurrency: currency }: CurrenciesRead,
  answer: ExchangeRatesResponse | null,
): RatesFound {
  const needed = currenciesToConvert(kept, currency);
  const perUnit = new Map<string, number>();
  if (needed.length === 0) {
    return { rates: { currency, perUnit }, conversion: null };
  }
  if (!answer || answer.day === null || answer.rates === null) {
    return NO_RATES;
  }
  for (const code of needed) {
    const rate = crossRate(answer.rates, code, currency);
    if (rate === null) {
      return NO_RATES;
    }
    perUnit.set(code, rate);
  }
  return {
    rates: { currency, perUnit },
    conversion: {
      currency,
      rateDate: answer.day,
      rates: [...perUnit].map(([code, rate]) => ({ currency: code, rate })),
    },
  };
}
