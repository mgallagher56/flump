/**
 * What a Self Assessment estimate still needs, on the Self Assessment pages and Home's card. In its
 * own file so Home does not load every word of those pages.
 */

/** One prompt per fact the estimate needs. */
export const ESTIMATE_MISSING_PROMPT = {
  annualSalary: {
    prompt:
      "Add your salary to see an estimated tax bill. It decides the tax band your other income falls in.",
    actionLabel: "Add salary",
  },
  selfEmploymentRecords: {
    prompt: "Add your self-employed income for this tax year to see an estimated tax bill.",
    actionLabel: "Add self-employed income",
  },
} as const;

export type EstimateMissingFact = keyof typeof ESTIMATE_MISSING_PROMPT;

/** The first missing fact a person can add, or null. */
export const addableEstimateFact = (
  missing: ReadonlyArray<string> | null | undefined,
): EstimateMissingFact | null =>
  (missing ?? []).find(
    (m): m is EstimateMissingFact => m === "annualSalary" || m === "selfEmploymentRecords",
  ) ?? null;

/**
 * Beside any tax figure (R6). The same words as `DELTA_PANEL_COPY.unverifiedBanner` in `@repo/ui`,
 * which web's badge reads.
 */
export const UNVERIFIED_NOTICE =
  "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them.";
