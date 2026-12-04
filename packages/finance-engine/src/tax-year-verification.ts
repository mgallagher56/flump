/**
 * Sign-off status of a UK tax year's rules (E17-N5, D4-B) and of each feature in it (E25-T8). Since
 * 20 Nov 2026 vectors are signed on a Fable decider decision (DECISIONS); older ones by the owner.
 *
 * Read from the generated sign-off table, not the vector catalogues (Fable decider, 4 Dec 2026,
 * option A), so no route that shows a take-home figure bundles the catalogues or the sign-off
 * hashing. The table holds raw facts; the provisional rule is applied here. The catalogue-reading
 * logic this replaced is `test-vectors/verification-from-vectors.ts`, which builds the table, and
 * `tax-signoff-table.test.ts` checks both give the same answers.
 */
import { TAX_SIGNOFF_TABLE } from "./tax-signoff-table.generated.js";
import { PROVISIONAL_UK_TAX_YEARS } from "./types.js";
import type { TaxSignoffRow, TaxSignoffTable, UkTaxFeature } from "./types.js";

export type { UkTaxFeature };

export type TaxVerification = { status: "verified" | "unverified"; detail: string };

/** The year's row, or undefined for a year with no row (which is unverified). */
function rowFor(year: string, table: TaxSignoffTable): TaxSignoffRow | undefined {
  return Object.hasOwn(table, year) ? table[year] : undefined;
}

/**
 * The one rule (ruling B, 20 Nov 2026): a provisional year's rates are announced, not yet law, so
 * it never reports "verified", however many of its vectors are signed. The marker is
 * PROVISIONAL_UK_TAX_YEARS, the one the tax-year calendar check reads, so removing a year from it
 * at Royal Assent flips this with no second edit and no regeneration. `provisionalYears` is for tests.
 */
function signoffStatus(
  year: string,
  allSigned: boolean,
  provisionalYears: ReadonlyArray<string>,
): TaxVerification["status"] {
  return !provisionalYears.includes(year) && allSigned ? "verified" : "unverified";
}

export function getTaxYearVerification(
  year: string,
  provisionalYears: ReadonlyArray<string> = PROVISIONAL_UK_TAX_YEARS,
  table: TaxSignoffTable = TAX_SIGNOFF_TABLE,
): TaxVerification {
  const row = rowFor(year, table);
  // The year is verified only when the Self Assessment vectors are signed too.
  const status = signoffStatus(year, row?.coreAndSelfAssessment === true, provisionalYears);
  if (provisionalYears.includes(year)) {
    // Wording only (signoffStatus decides the status). "Checked" is said only when every vector
    // for the year is signed, the what-if ones (HICBC, relief at source) included, since the
    // figures shown beside this detail include them.
    return {
      status,
      detail:
        row?.everyVector === true
          ? `${year} figures use rates that are announced but not yet law. They have been checked against the announced rates. Treat them as an estimate.`
          : `${year} figures use rates that are announced but not yet law. Treat them as an estimate and check them against HMRC.`,
    };
  }
  // Wording says what is true: the year's test cases are checked against the published rates. It
  // never suggests that a person or an accountant checked the figures.
  return status === "verified"
    ? {
        status,
        detail: `${year} figures have been checked against the published rates. Checks of separate features, such as the Child Benefit charge, are not reported here.`,
      }
    : {
        status,
        detail: `${year} figures have not yet all been checked against the published rates. Treat them as an estimate and check them against HMRC.`,
      };
}

/**
 * Sign-off status of one feature in one tax year (E25-T8, DECISIONS round 4 addendum D1 (b)).
 * A feature is "verified" only when it has vectors for the year and every one is validly signed.
 * Features are independent, so adding E25 vectors never un-signs a year whose `core` vectors are signed.
 */
export function getTaxFeatureVerification(
  year: string,
  feature: UkTaxFeature,
  table: TaxSignoffTable = TAX_SIGNOFF_TABLE,
  provisionalYears: ReadonlyArray<string> = PROVISIONAL_UK_TAX_YEARS,
): TaxVerification["status"] {
  return signoffStatus(year, rowFor(year, table)?.features[feature] === true, provisionalYears);
}
