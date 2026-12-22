/**
 * Net worth history's "Show recorded against estimate" words (E30 v2 V4), read by web's
 * `ForecastComparison` and `SnapshotHistoryPage` and the phone's net worth history, so one edit
 * here changes both. Words only one app shows say "Web." or "Phone." on their line. Neutral
 * whichever figure is higher (advice policy R1).
 */

export const FORECAST_COPY = {
  /** The quiet drawer. */
  show: "Show recorded against estimate",
  /** Phone. */
  hide: "Hide recorded against estimate",
  chartTitle: "Recorded net worth against the estimate",
  method:
    "The estimate starts from your recorded net worth in the month you pick. Each account then grows or pays down at its saved rate and monthly payment.",
  pastRates: "It uses today's saved rates and payments for past months too.",
  startLabel: "Start month",
  figureLabel: "Difference from the estimate",
  recorded: "Recorded",
  estimate: "Estimate",
  notRecorded: "Not recorded",
  tableCaption: "Recorded net worth and the estimate by month",
  differenceColumn: "Recorded minus estimate",
  /** The chart legend's label. */
  keyLabel: "Lines on the chart",
} as const;

/** "Your recorded net worth was £120 different from the estimate in March 2026." */
export const differenceSentence = (sizeText: string, size: number, monthName: string): string =>
  size === 0
    ? `Your recorded net worth was the same as the estimate in ${monthName}.`
    : `Your recorded net worth was ${sizeText} different from the estimate in ${monthName}.`;

/** "In March 2026 your recorded net worth was £A and the estimate was £B." */
export const forecastSummary = (monthName: string, recorded: string, estimate: string): string =>
  `In ${monthName} your recorded net worth was ${recorded} and the estimate was ${estimate}.`;
