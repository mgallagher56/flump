/*
 * Pounds in en-GB. Kept apart from `figureFormats.ts`, which brings the finance engine with it, so
 * a page of fixed example figures can write them without that weight.
 */

const gbp = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});
const gbpPence = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** £12,345 */
export const formatGbp = (value: number) => gbp.format(Math.round(value));
/** £1,234.56 */
export const formatGbpPence = (value: number) => gbpPence.format(value);
