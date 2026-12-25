import { taxYearToParam } from "@flump/finance-engine";
import type { TaxSource } from "@flump/finance-engine";

/**
 * Where the Self Assessment pages and the facts they read are. Home links to them, so this file
 * must not import the pages' words or selectors: they would load with Home.
 */

/** Where the salary is saved. */
export const SALARY_SETTINGS_PATH = "/app/profile#settings-age-and-pay";

/** The Self Assessment list page, on a tax year when one is given. */
export const selfAssessmentPath = (taxYear?: string): string =>
  taxYear ? `/app/self-assessment?year=${taxYearToParam(taxYear)}` : "/app/self-assessment";

/** One income source's page, on a tax year when one is given. */
export const sourcePagePath = (source: TaxSource, taxYear?: string): string =>
  `/app/self-assessment/${source}${taxYear ? `?year=${taxYearToParam(taxYear)}` : ""}`;
