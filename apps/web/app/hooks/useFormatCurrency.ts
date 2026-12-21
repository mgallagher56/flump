import { currencySymbol, displayCurrency } from "@flump/format";

const LOCALE = "en-GB";

/** Amounts in the person's own currency (their profile's, set in root.tsx), written the en-GB way. */
export function useFormatCurrency() {
  const currency = displayCurrency();
  const format = (val: number, digits: number, options?: Intl.NumberFormatOptions) =>
    Intl.NumberFormat(LOCALE, {
      style: "currency",
      currency,
      maximumFractionDigits: digits,
      ...options,
    }).format(val);

  return {
    formatCurrency: (val: number, options?: Intl.NumberFormatOptions) => format(val, 0, options),
    formatCurrencyDecimal: (val: number, options?: Intl.NumberFormatOptions) =>
      format(val, 2, options),
    currency,
    symbol: currencySymbol(),
  };
}
