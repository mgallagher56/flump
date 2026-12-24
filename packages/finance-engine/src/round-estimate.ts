/** What an estimate of this size is rounded to the nearest of: 1 under 1,000, 100 for 30,019. */
export const estimateStep = (value: number): number => {
  const magnitude = Math.abs(value);
  return magnitude < 1000 ? 1 : 10 ** (Math.floor(Math.log10(magnitude)) - 2);
};

/**
 * Round a long-range estimate to three significant figures (E16 P8: precision implies certainty).
 * £205,628 becomes £206,000, £41,512 becomes £41,500 and £13,852 becomes £13,900. Values under
 * £1,000 keep whole pounds. One rule for every long projection (pension, savings and mortgage),
 * moved here from web's `utils/roundEstimate.ts` so the mobile app rounds the same way (E12 S11).
 */
export const roundEstimate = (value: number): number => {
  if (!Number.isFinite(value)) {
    return 0;
  }
  if (Math.abs(value) < 1000) {
    return Math.round(value) || 0;
  }
  const step = estimateStep(value);
  const rounded = Math.round(value / step) * step;
  return rounded === 0 ? 0 : rounded;
};

/**
 * "~£206,000": a long-range estimate rounded to three significant figures (Rule B9), written with
 * the caller's pounds formatter. Kept here, not in `retirement-page.ts`, so web's shared
 * `utils/roundEstimate.ts` does not pull the Retirement page's rules into other routes' bundles.
 */
export const formatEstimate = (value: number, formatPounds: (value: number) => string): string => {
  const rounded = roundEstimate(value);
  // A shortfall reads "−~£2,310" (U+2212 first, as the signed change does), never "~-£2,310": the
  // minus belongs to the figure, the "~" to the amount.
  return rounded < 0 ? `\u2212~${formatPounds(-rounded)}` : `~${formatPounds(rounded)}`;
};
