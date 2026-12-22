import { Column, Entity, PrimaryColumn } from "typeorm";

/**
 * A day's average exchange rates, as Frankfurter gave them (AddExchangeRateDays1798447100000). One
 * row a day at most, for the days somebody needed. Nothing about a person: not
 * who asked, or for which currency.
 */
@Entity("exchange_rate_days")
export class ExchangeRateDay {
  /** "YYYY-MM-DD". */
  @PrimaryColumn({ type: "date" })
  day: string;

  /** How much of each currency one euro bought. */
  @Column({ type: "jsonb" })
  rates: Record<string, number>;

  @Column({ name: "fetched_at", type: "timestamptz" })
  fetchedAt: Date;
}
