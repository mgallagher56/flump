import { selectSelfAssessmentPage } from "@flump/finance-engine/self-assessment";
import { SHARES_DIFFER, TRADING } from "../../features/tax/selfAssessmentTestData";
import type { TaxWorkingsProps } from "./TaxWorkings";

const noop = () => undefined;

/** The engine's page for a case of web's characterisation test, in 2026/27. */
const pageFor = (
  records: Parameters<typeof selectSelfAssessmentPage>[0]["records"],
  accounts: Parameters<typeof selectSelfAssessmentPage>[0]["accounts"],
  facts: { employmentType: string; annualSalary: number | null },
) =>
  selectSelfAssessmentPage({
    records,
    accounts,
    facts: { ...facts, taxRegion: "ENGLAND" },
    chosenYear: "2026/27",
    currentTaxYear: "2026/27",
  });

const trading = pageFor(TRADING, [], { employmentType: "self-employed", annualSalary: null });
const shares = pageFor(SHARES_DIFFER.records, SHARES_DIFFER.accounts, {
  employmentType: "employed",
  annualSalary: 60_000,
});

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const taxWorkingsStates = {
  /** £24,000 of trading income, self-employed, no salary: a £2,712 bill. */
  trading: {
    taxYear: "2026/27",
    workings: trading.workings,
    savedSalary: null,
    onEditSalary: noop,
  },
  /** £60,000 salary and rent at different shares: a £6,240 bill, Flat B's share line. */
  sharesDiffer: {
    taxYear: "2026/27",
    workings: shares.workings,
    shareLines: shares.shareLines,
    savedSalary: 60_000,
    onEditSalary: noop,
  },
  /** The estimate is unknown (no salary saved): only the saved salary line. */
  unknown: { taxYear: "2026/27", workings: null, savedSalary: null, onEditSalary: noop },
} satisfies Record<string, TaxWorkingsProps>;

/**
 * The same on a wide page (the gallery shows them as on one): Your figures in two fifths beside
 * the workings in three, and with no workings the figures keeping their two fifths.
 */
export const taxWorkingsWideStates = {
  wideTrading: taxWorkingsStates.trading,
  wideUnknown: taxWorkingsStates.unknown,
} satisfies Record<string, TaxWorkingsProps>;
