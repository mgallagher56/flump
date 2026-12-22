import type { PriceOptions } from "./usePrice";

const original = { amount: 99, currency: "USD", rate: 1.32 };

/** What the form starts from: `usePrice` makes the fields' own props of it. */
export const currencyFieldsStates = {
  own: { ownCurrency: "GBP", saved: { amount: 12.5 } },
  byRate: { ownCurrency: "GBP", saved: { amount: 75, original } },
  charged: {
    ownCurrency: "GBP",
    saved: { amount: 76.12, original: { ...original, rate: null } },
  },
} satisfies Record<string, PriceOptions>;
