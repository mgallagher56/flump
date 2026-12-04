/**
 * Sign-off status of a UK tax year, read from the vector catalogues themselves (E17-N5, D4-B,
 * E25-T8). This is the logic `tax-year-verification.ts` ran before the sign-off table (Fable decider,
 * 4 Dec 2026, option A), kept unchanged. Only `scripts/generate-tax-signoff-table.ts` and tests use
 * it: app code reads the generated table, so no route bundles the catalogues or the sign-off hashing.
 * `buildTaxSignoffTable` writes the raw facts the table holds, with no provisional rule applied.
 */
import type { TaxVerification } from "../tax-year-verification.js";
import { SUPPORTED_UK_TAX_YEARS } from "../types.js";
import type { TaxSignoffRow, TaxSignoffTable, UkTaxFeature } from "../types.js";
import { PROVISIONAL_UK_TAX_YEARS } from "../types.js";
import { yearVerification } from "./signoff.js";
import type { SignableVector } from "./signoff.js";
import { UK_SELF_ASSESSMENT_VECTORS } from "./uk-self-assessment.vectors.js";
import { UK_TAX_VECTORS } from "./uk-tax.vectors.js";
import { selectUkWhatIfVectors, UK_WHATIF_VECTORS } from "./uk-whatif.vectors.js";
import type { UkWhatIfVector } from "./uk-whatif.vectors.js";

/**
 * The one rule (ruling B, 20 Nov 2026): a provisional year's rates are announced, not yet law, so
 * it never reports "verified", however many of its vectors are signed. The marker is
 * PROVISIONAL_UK_TAX_YEARS, the one the tax-year calendar check reads, so removing a year from it
 * at Royal Assent flips this with no second edit. `provisionalYears` is for tests.
 */
function signoffStatus(
  year: string,
  vectors: ReadonlyArray<SignableVector>,
  provisionalYears: ReadonlyArray<string>,
): TaxVerification["status"] {
  return provisionalYears.includes(year) ? "unverified" : yearVerification(year, vectors);
}

/** The catalogues a year's status and wording are read from. Tests pass fixtures. */
export interface TaxYearCatalogues {
  core: ReadonlyArray<SignableVector>;
  selfAssessment: ReadonlyArray<SignableVector>;
  whatIf: ReadonlyArray<SignableVector>;
}

export function taxYearVerificationFromVectors(
  year: string,
  provisionalYears: ReadonlyArray<string> = PROVISIONAL_UK_TAX_YEARS,
  catalogues: TaxYearCatalogues = {
    core: UK_TAX_VECTORS,
    selfAssessment: UK_SELF_ASSESSMENT_VECTORS,
    whatIf: selectUkWhatIfVectors(),
  },
): TaxVerification {
  // The year is verified only when the Self Assessment vectors are signed too.
  const vectors = [...catalogues.core, ...catalogues.selfAssessment];
  const status = signoffStatus(year, vectors, provisionalYears);
  if (provisionalYears.includes(year)) {
    // Wording only (signoffStatus decides the status). "Checked" is said only when every vector
    // for the year is signed, the what-if ones (HICBC, relief at source) included, since the
    // figures shown beside this detail include them.
    const everyVectorSigned =
      yearVerification(year, [...vectors, ...catalogues.whatIf]) === "verified";
    return {
      status,
      detail: everyVectorSigned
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

/** Vectors that decide a feature's status: `core` is the original catalogue, the rest are E25's. */
function vectorsForFeature(
  feature: UkTaxFeature,
  catalogues: TaxVectorCatalogues,
): ReadonlyArray<SignableVector> {
  return feature === "core"
    ? catalogues.core
    : selectUkWhatIfVectors({ feature }, catalogues.whatIf);
}

/** The vector catalogues a status is read from. Tests pass fixtures; callers use the defaults. */
export interface TaxVectorCatalogues {
  core: ReadonlyArray<SignableVector>;
  whatIf: Parameters<typeof selectUkWhatIfVectors>[1];
}

const DEFAULT_CATALOGUES: TaxVectorCatalogues = { core: UK_TAX_VECTORS, whatIf: undefined };

/**
 * Sign-off status of one feature in one tax year (E25-T8, DECISIONS round 4 addendum D1 (b)).
 * A feature is "verified" only when it has vectors for the year and every one is validly signed.
 * Features are independent, so adding E25 vectors never un-signs a year whose `core` vectors are signed.
 */
export function taxFeatureVerificationFromVectors(
  year: string,
  feature: UkTaxFeature,
  catalogues: TaxVectorCatalogues = DEFAULT_CATALOGUES,
  provisionalYears: ReadonlyArray<string> = PROVISIONAL_UK_TAX_YEARS,
): TaxVerification["status"] {
  return signoffStatus(year, vectorsForFeature(feature, catalogues), provisionalYears);
}

/** The catalogues the sign-off table is built from: the core, Self Assessment and what-if ones. */
export interface TaxSignoffCatalogues {
  core: ReadonlyArray<SignableVector>;
  selfAssessment: ReadonlyArray<SignableVector>;
  whatIf: ReadonlyArray<UkWhatIfVector>;
}

export const UK_TAX_SIGNOFF_CATALOGUES: TaxSignoffCatalogues = {
  core: UK_TAX_VECTORS,
  selfAssessment: UK_SELF_ASSESSMENT_VECTORS,
  whatIf: UK_WHATIF_VECTORS,
};

/**
 * The raw sign-off facts of every supported year and every year any catalogue has vectors for, in
 * year order. No provisional rule is applied: the runtime functions apply PROVISIONAL_UK_TAX_YEARS,
 * so Royal Assent stays a one-line edit there and needs no regeneration.
 */
export function buildTaxSignoffTable(catalogues: TaxSignoffCatalogues): TaxSignoffTable {
  const years = new Set<string>(SUPPORTED_UK_TAX_YEARS);
  for (const v of [...catalogues.core, ...catalogues.selfAssessment, ...catalogues.whatIf]) {
    years.add(v.taxYear);
  }
  const coreAndSelfAssessment = [...catalogues.core, ...catalogues.selfAssessment];
  const table: Record<string, TaxSignoffRow> = {};
  for (const year of [...years].sort()) {
    const signed = (feature: UkTaxFeature) =>
      taxFeatureVerificationFromVectors(year, feature, catalogues, []) === "verified";
    table[year] = {
      features: {
        core: signed("core"),
        hicbc: signed("hicbc"),
        whatIf: signed("whatIf"),
        scheduled: signed("scheduled"),
      },
      coreAndSelfAssessment: yearVerification(year, coreAndSelfAssessment) === "verified",
      everyVector:
        yearVerification(year, [...coreAndSelfAssessment, ...catalogues.whatIf]) === "verified",
    };
  }
  return table;
}
