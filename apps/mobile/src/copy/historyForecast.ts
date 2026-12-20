/**
 * Net worth history's "Show recorded against estimate" (E30 v2 V4 on the phone), copied from web's
 * `ForecastComparison` (`FORECAST_COPY`, `differenceSentence`, `forecastSummary`) and the drawer's
 * words in `SnapshotHistoryPage`'s `HISTORY_COPY`. Web's `historyForecastCopyParity.test.tsx` pins
 * each one to web's own. Neutral whichever figure is higher (advice policy R1).
 */

export const FORECAST_COPY = {
  /** Web's quiet drawer. */
  show: "Show recorded against estimate",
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
  /** Web's legend label. */
  keyLabel: "Lines on the chart",
} as const;

/** Web's `differenceSentence`: "Your recorded net worth was £120 different from the estimate in March 2026." */
export const differenceSentence = (sizeText: string, size: number, monthName: string): string =>
  size === 0
    ? `Your recorded net worth was the same as the estimate in ${monthName}.`
    : `Your recorded net worth was ${sizeText} different from the estimate in ${monthName}.`;

/** Web's `forecastSummary`: "In March 2026 your recorded net worth was £A and the estimate was £B." */
export const forecastSummary = (monthName: string, recorded: string, estimate: string): string =>
  `In ${monthName} your recorded net worth was ${recorded} and the estimate was ${estimate}.`;
