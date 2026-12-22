import { amountProblem, SPLIT_COST_FORM } from "@flump/copy/splitCosts";
import { convertCost } from "@flump/finance-engine/split-costs";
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

  const abroad = currency !== ownCurrency;
  const isEmpty = optional && asked === null;
  const converted = asked !== null && rate !== null ? convertCost(asked, rate) : null;
  const ownAmount = byRate ? converted : charged;
  const askedLine = isEmpty ? undefined : amountProblem(asked);
  // The rate is only wrong once there is an amount for it to turn into.
  const rateLine =
    abroad && byRate && !isEmpty && !askedLine && converted === null
      ? SPLIT_COST_FORM.rateMissing
      : undefined;
  const chargedLine = abroad && !byRate && !isEmpty ? amountProblem(charged) : undefined;

  return {
    ownCurrency,
    optional,
    /** In your own currency, or null while there is none. */
    amount: abroad && !isEmpty ? ownAmount : asked,
    original:
      abroad && asked !== null ? { amount: asked, currency, rate: byRate ? rate : null } : null,
    ready: !askedLine && !rateLine && !chargedLine,
    lines: { asked: askedLine, rate: rateLine, charged: chargedLine },
    abroad,
    converted,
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
