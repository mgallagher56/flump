import { EXCHANGE_RATE_DAYS } from "@flump/api-contract";
import { readPrice } from "@flump/copy/splitCosts";
import { hasRatesFor, offeredRate } from "@flump/finance-engine/split-costs";
import type { OfferedRate } from "@flump/finance-engine/split-costs";
import { useState } from "react";
import { useDayRates } from "./useDayRates";

/** What was really asked, when it was in another currency. */
interface OriginalPrice {
  amount: number;
  currency: string;
  /** How much of that currency one unit of your own buys. Null when the charge was typed. */
  rate?: number | null;
}

/** What a rate can start from. Without this the person types it. */
interface RateStart {
  /** The day whose rate is looked up, or null while the date is not one. */
  day: string | null;
  today: string;
  /** Costs whose last rate stands in when the day's cannot be had. */
  costs: Parameters<typeof offeredRate>[0]["costs"];
}

export interface PriceOptions {
  /** The currency the amount is kept in. */
  ownCurrency: string;
  saved: { amount?: number | null; original?: OriginalPrice | null } | null;
  /** True where the amount can be left empty. */
  optional?: boolean;
  rates?: RateStart;
}

/** A saved rate counts as typed, so a day's rate never takes its place. */
function savedRate(original: OriginalPrice | null): { rate: number } | null {
  const rate = original?.rate ?? null;
  return rate === null ? null : { rate };
}

/**
 * An amount as it is typed: in your own currency, or in another with either a rate or what the bank
 * charged. `PriceFields` draws it.
 */
export function usePrice({ ownCurrency, saved, optional = false, rates }: PriceOptions) {
  const original = saved?.original ?? null;
  const [currency, setCurrency] = useState(original?.currency ?? ownCurrency);
  // The amount as asked: in `currency`, which is your own unless another was chosen.
  const [asked, setAsked] = useState<number | null>(original?.amount ?? saved?.amount ?? null);
  const [byRate, setByRate] = useState(original ? (original.rate ?? null) !== null : true);
  // Null until the person changes the rate: until then it follows the currency and the date.
  const [typedRate, setTypedRate] = useState<{ rate: number | null } | null>(savedRate(original));
  const [inRateBox, setInRateBox] = useState(false);
  // As the form opened, so a cost somebody else adds meanwhile never changes the rate shown.
  const [costs] = useState(rates?.costs ?? []);
  const [charged, setCharged] = useState<number | null>(original ? (saved?.amount ?? null) : null);

  /** Starts again from another amount, such as that of the cost a payment is for. */
  const fill = (from: PriceOptions["saved"]) => {
    const other = from?.original ?? null;
    setCurrency(other?.currency ?? ownCurrency);
    setAsked(other?.amount ?? from?.amount ?? null);
    setByRate(other ? (other.rate ?? null) !== null : true);
    setTypedRate(savedRate(other));
    setCharged(other ? (from?.amount ?? null) : null);
  };

  const abroad = currency !== ownCurrency;
  const day = rates?.day ?? null;
  const asksRate =
    abroad &&
    byRate &&
    !typedRate &&
    day !== null &&
    hasRatesFor(day, rates?.today ?? day, EXCHANGE_RATE_DAYS);
  const lookup = useDayRates(asksRate ? day : null);
  const offered: OfferedRate = rates
    ? offeredRate({
        typed: typedRate,
        // Someone in the empty box is about to type: the rate fills in once they leave it.
        lookup: inRateBox ? "looking" : lookup,
        costs,
        group: ownCurrency,
        other: currency,
      })
    : { from: "typed", rate: typedRate?.rate ?? null };
  const { rate } = offered;

  return {
    fill,
    ...readPrice({
      ownCurrency,
      currency,
      asked,
      byRate,
      rate,
      charged,
      optional,
      isLooking: offered.from === "looking",
    }),
    ownCurrency,
    optional,
    currency,
    pickCurrency: (next: string) => {
      setCurrency(next);
      setTypedRate(null);
    },
    asked,
    setAsked,
    byRate,
    setByRate,
    offered,
    typeRate: (next: number | null) => {
      if (next !== rate) {
        setTypedRate({ rate: next });
      }
    },
    enterRateBox: () => setInRateBox(offered.from === "looking"),
    leaveRateBox: () => setInRateBox(false),
    /** All that has been typed, for a form to tell when any of it changes. */
    typed: [currency, asked, byRate, typedRate, charged],
    charged,
    setCharged,
  };
}

export type Price = ReturnType<typeof usePrice>;
