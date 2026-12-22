import { EXCHANGE_RATE_CURRENCIES, EXCHANGE_RATE_DAYS } from "@flump/api-contract";
import type { ExchangeRatesResponse } from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/finance-engine";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { Between, DataSource } from "typeorm";
import type { Repository } from "typeorm";
import { ExchangeRateDay } from "../../entities/exchange-rate-day.entity";
import { RATES_SOURCE, RatesSourceError } from "./frankfurter.client";
import type { DayRates, RatesSource } from "./frankfurter.client";
import { DAY_MS, daysBefore, NEAR_ENOUGH_DAYS } from "./rate-days";

const HOUR_MS = 60 * 60 * 1000;

/** Central banks publish through the day, so a day's rates can still change until it is well over. */
const SETTLED_AFTER_MS = 3 * DAY_MS;
const REFRESH_AFTER_MS = 6 * HOUR_MS;
/** After the source fails, how long before it is asked again: the form never waits on it twice. */
const REST_MS = 60 * 1000;
/** Days asked for at once: the rest use what is kept, so nobody can make Flump flood the source. */
const MOST_AT_ONCE = 4;

const NONE: ExchangeRatesResponse = { day: null, rates: null };

/**
 * The exchange rates for a day. A day is asked for when somebody first needs it, and kept, so most
 * answers come from Flump's own database and a day already held survives an outage of the source.
 * It never throws because the source is down: with no rate, the person types one.
 */
@Injectable()
export class ExchangeRatesService {
  private readonly logger = new Logger("ExchangeRates");
  private readonly finding = new Map<string, Promise<ExchangeRateDay | null>>();
  private asking = 0;
  private restUntil = 0;

  constructor(
    private readonly dataSource: DataSource,
    @Inject(RATES_SOURCE) private readonly source: RatesSource,
  ) {}

  private get days(): Repository<ExchangeRateDay> {
    return this.dataSource.getRepository(ExchangeRateDay);
  }

  async ratesFor(date: string, now: Date = new Date()): Promise<ExchangeRatesResponse> {
    const today = getUkCalendarDate(now);
    // A cost can be dated ahead, and there are no rates for a day that has not come.
    const day = date > today ? today : date;
    if (day < daysBefore(today, EXCHANGE_RATE_DAYS)) {
      return NONE;
    }
    const latest = (await this.find(day, now)) ?? (await this.nearest(day));
    return latest ? answer(latest) : NONE;
  }

  /**
   * Everybody who needs the same day at the same moment waits on one look, from reading what is kept
   * to keeping the answer. Were the read outside it, a slow one could miss an answer just kept.
   */
  private find(day: string, now: Date): Promise<ExchangeRateDay | null> {
    const underWay = this.finding.get(day);
    if (underWay) {
      return underWay;
    }
    const found = this.keptOrAsked(day, now).finally(() => this.finding.delete(day));
    this.finding.set(day, found);
    return found;
  }

  private async keptOrAsked(day: string, now: Date): Promise<ExchangeRateDay | null> {
    const held = await this.days.findOneBy({ day });
    if (held && isFresh(held, now)) {
      return held;
    }
    if (now.getTime() < this.restUntil || this.asking >= MOST_AT_ONCE) {
      return held;
    }
    this.asking += 1;
    try {
      return (await this.fetchAndKeep(day, held, now)) ?? held;
    } finally {
      this.asking -= 1;
    }
  }

  private async fetchAndKeep(
    day: string,
    held: ExchangeRateDay | null,
    now: Date,
  ): Promise<ExchangeRateDay | null> {
    let rates: DayRates;
    try {
      rates = await this.source.ratesOn(day);
    } catch (error) {
      this.restUntil = now.getTime() + REST_MS;
      const why = error instanceof RatesSourceError ? error.message : "failed";
      this.logger.warn(`no rates from the source: ${why}`);
      return null;
    }
    // An answer with a currency missing never takes away a rate there was.
    const kept = { day, rates: { ...held?.rates, ...rates }, fetchedAt: now };
    try {
      await this.days.upsert(kept, ["day"]);
    } catch {
      this.logger.error("a day's rates could not be kept");
    }
    return kept;
  }

  private nearest(day: string): Promise<ExchangeRateDay | null> {
    return this.days.findOne({
      where: { day: Between(daysBefore(day, NEAR_ENOUGH_DAYS), day) },
      order: { day: "DESC" },
    });
  }
}

const answer = ({ day, rates }: ExchangeRateDay): ExchangeRatesResponse => ({ day, rates });

/** Old enough to have settled, and whole: anything less is asked for again after a while. */
function isFresh({ day, rates, fetchedAt }: ExchangeRateDay, now: Date): boolean {
  const settled =
    fetchedAt.getTime() >= Date.parse(day) + SETTLED_AFTER_MS &&
    EXCHANGE_RATE_CURRENCIES.every((code) => rates[code] !== undefined);
  return settled || now.getTime() - fetchedAt.getTime() < REFRESH_AFTER_MS;
}
