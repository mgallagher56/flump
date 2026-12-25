/**
 * The contribution input's rules and words that the Pension page and the Retirement plan share
 * (E12 S12, split out for S21): the what-if ceiling and the helper under a contribution input. In
 * a file of their own so the Retirement plan's narrow entry (`@flump/finance-engine/retirement`)
 * does not reach the Pension page and its take-home what-if, as `real-rate.ts` was split for the
 * Savings entry. `pension-page.ts` re-exports them, so nothing that imported them changes.
 */

/** Highest contribution the what-if inputs offer, as a percentage of pay. */
export const MAX_CONTRIBUTION_PERCENT = 40;

/** The what-if input's ceiling: 40%, or the saved rate when that is higher. */
export const contributionInputMax = (savedPercent: number): number =>
  Math.max(MAX_CONTRIBUTION_PERCENT, savedPercent);

/** Helper text under a what-if contribution input once it has been changed. */
export const CONTRIBUTION_EDITED_TEXT = "Edited. Not saved.";

let percentFormatter: Intl.NumberFormat | undefined;

/** A percentage to at most two places: "5", "5.13". */
export const contributionPercentText = (n: number): string => {
  percentFormatter ??= new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
  return percentFormatter.format(n);
};

/** "5% of salary", or undefined when the rate is not known. */
export const contributionPercentHint = (percent: number | null | undefined): string | undefined =>
  typeof percent === "number" && Number.isFinite(percent)
    ? `${contributionPercentText(percent)}% of salary`
    : undefined;

/** "About £175 a month", or undefined when the pounds are not known (no salary saved). */
export const contributionMonthlyHint = (
  monthly: number | null | undefined,
  formatPounds: (value: number) => string,
): string | undefined =>
  typeof monthly === "number" && Number.isFinite(monthly)
    ? `About ${formatPounds(monthly)} a month`
    : undefined;

/**
 * The helper under a what-if contribution input: the pounds a month the rate comes to (left out
 * without a salary), then "Edited. Not saved." once the input has been changed.
 */
export const contributionSliderHelper = (
  monthly: number | null | undefined,
  edited: boolean,
  formatPounds: (value: number) => string,
): string | undefined => {
  const parts: Array<string> = [];
  const pounds = contributionMonthlyHint(monthly, formatPounds);
  if (pounds) {
    parts.push(`${pounds}.`);
  }
  if (edited) {
    parts.push(CONTRIBUTION_EDITED_TEXT);
  }
  return parts.length > 0 ? parts.join(" ") : undefined;
};
