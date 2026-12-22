import { readPrice } from "@flump/copy/splitCosts";
import { useState } from "react";

/** What was really asked, when it was in another currency. */
interface OriginalPrice {
  amount: number;
  currency: string;
  /** How much of that currency one unit of your own buys. Null when the charge was typed. */
  rate?: number | null;
}

export interface PriceOptions {
  /** The currency the amount is kept in. */
  ownCurrency: string;
  saved: { amount?: number | null; original?: OriginalPrice | null } | null;
  /** True where the amount can be left empty. */
  optional?: boolean;
  /** A rate to start from when a currency is picked. */
  rateFor?: (currency: string) => number | null;
}

/**
 * An amount as it is typed: in your own currency, or in another with either a rate or what the bank
 * charged. `PriceFields` draws it.
 */
export function usePrice({ ownCurrency, saved, optional = false, rateFor }: PriceOptions) {
  const original = saved?.original ?? null;
  const [currency, setCurrency] = useState(original?.currency ?? ownCurrency);
  // The amount as asked: in `currency`, which is your own unless another was chosen.
  const [asked, setAsked] = useState<number | null>(original?.amount ?? saved?.amount ?? null);
  const [byRate, setByRate] = useState(original ? (original.rate ?? null) !== null : true);
  const [rate, setRate] = useState<number | null>(original?.rate ?? null);
  const [charged, setCharged] = useState<number | null>(original ? (saved?.amount ?? null) : null);

  /** Starts again from another amount, such as that of the cost a payment is for. */
  const fill = (from: PriceOptions["saved"]) => {
    const other = from?.original ?? null;
    setCurrency(other?.currency ?? ownCurrency);
    setAsked(other?.amount ?? from?.amount ?? null);
    setByRate(other ? (other.rate ?? null) !== null : true);
    setRate(other?.rate ?? null);
    setCharged(other ? (from?.amount ?? null) : null);
  };

  return {
    fill,
    ...readPrice({ ownCurrency, currency, asked, byRate, rate, charged, optional }),
    ownCurrency,
    optional,
    currency,
    pickCurrency: (next: string) => {
      setCurrency(next);
      setRate(rateFor?.(next) ?? null);
    },
    asked,
    setAsked,
    byRate,
    setByRate,
    rate,
    setRate,
    charged,
    setCharged,
  };
}

export type Price = ReturnType<typeof usePrice>;
