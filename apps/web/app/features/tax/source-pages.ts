import { SELF_ASSESSMENT_SOURCE_ORDER, taxYearToParam } from "@flump/finance-engine";
import type { TaxSource } from "@flump/finance-engine";

/** True for an income source with its own page (the engine's source order). */
export const isSourcePageSource = (value: string | undefined): value is TaxSource =>
  (SELF_ASSESSMENT_SOURCE_ORDER as ReadonlyArray<string>).includes(value ?? "");

/** The Self Assessment list page, on a tax year when one is given. */
export const selfAssessmentPath = (taxYear?: string): string =>
  taxYear ? `/app/self-assessment?year=${taxYearToParam(taxYear)}` : "/app/self-assessment";

/** One income source's page, on a tax year when one is given. */
export const sourcePagePath = (source: TaxSource, taxYear?: string): string =>
  `/app/self-assessment/${source}${taxYear ? `?year=${taxYearToParam(taxYear)}` : ""}`;
