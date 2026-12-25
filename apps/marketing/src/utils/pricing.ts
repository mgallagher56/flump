import { BUSINESS_DETAILS, FREE_PLAN_LIMITS, formatPrice } from "@flump/business-details";

/**
 * The single place the marketing site reads Flump Plus prices and the free plan's limits from.
 * The figures live in `packages/business-details` (owner runbook: docs/runbooks/business-details.md),
 * which the web app's Plus page and the backend read too, and Stripe charges the same prices.
 *
 * The site shows them only once Flump Plus is open to everyone (`isPlusOpen` in openAreas.ts): until
 * then Plus cannot be bought, so the pricing page names no price at all.
 */

/** One Flump Plus option as the pricing page lists it. */
export interface PlusPriceOption {
  label: "Monthly" | "Annual";
  /** The price with how often it is paid, such as "£44.99 a year". */
  price: string;
}

/** Builds the options from business details. Exported for the tests. */
export function plusPriceOptions(
  price: typeof BUSINESS_DETAILS.price = BUSINESS_DETAILS.price,
): ReadonlyArray<PlusPriceOption> {
  if (price.isPlaceholder) {
    // A stand-in price is never shown: the page then lists Plus without prices.
    return [];
  }
  return [
    { label: "Monthly", price: `${formatPrice(price.value.monthly)} a month` },
    { label: "Annual", price: `${formatPrice(price.value.annual)} a year` },
  ];
}

export const PLUS_PRICE_OPTIONS = plusPriceOptions();

/** The same for Flump Plus for two: one payment, two accounts. */
export const PLUS_FOR_TWO_PRICE_OPTIONS = plusPriceOptions(BUSINESS_DETAILS.priceForTwo);

/** The free plan's limits in words, as the page and the FAQ say them. */
export const FREE_PLAN_LIMITS_PHRASE = `${FREE_PLAN_LIMITS.invoicesPerMonth} invoices a month and ${FREE_PLAN_LIMITS.receiptsPerTaxYear} receipts a tax year`;

/**
 * How many plans Flump Plus saves. Written here because the contract's own figure would bring its
 * schemas into the page's first load; a test holds the two together.
 */
export const PLUS_SAVED_PLANS = 100;

/** The prices as one run of text ("... a month or ... a year"). */
export function plusPricesSentence(options: ReadonlyArray<PlusPriceOption> = PLUS_PRICE_OPTIONS) {
  const prices = options.map((option) => option.price);
  return prices.length > 1
    ? `${prices.slice(0, -1).join(", ")} or ${prices.at(-1) ?? ""}`
    : (prices[0] ?? "");
}
