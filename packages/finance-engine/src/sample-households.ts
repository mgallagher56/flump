import { sampleHomeowner } from "./sample-households/homeowner.js";
import { sampleRenter } from "./sample-households/renter.js";
import type { SampleHouseholdFixture } from "./sample-households/sample-rows.js";

export type SampleHouseholdKey = "renter" | "homeowner";

/**
 * The month the sample households are "now": 15 November 2026, UTC. Every date-based estimate a
 * sample shows (when the debts are paid off, a savings history) is measured from it, so the
 * marketing site's samples agree with one another, the server render and the browser agree, and
 * screenshots do not move with the clock.
 */
export const SAMPLE_AS_OF = new Date(Date.UTC(2026, 10, 15));

export interface SampleHousehold {
  key: SampleHouseholdKey;
  label: string;
  description: string;
  fixture: SampleHouseholdFixture;
  /**
   * The employer's workplace pension contribution, as a percentage of salary, that the sample
   * previews show. Sample data only: the persona profile type has no employer rate, so it sits
   * here; null means not set.
   */
  pensionEmployerPercent: number | null;
}

/**
 * Static sample households for marketing previews and illustrative sandbox views. Their fixtures
 * live in `sample-households/`, apart from the engine's test personas, so the sample figures can
 * change without moving a test persona's hand-worked values.
 *
 * Both earn GBP 35,000 in England and have the same net worth, GBP 40,000, made of different
 * accounts (owner, 16 December 2026), so the renting and mortgage toggle compares housing only.
 *
 * Renter: renting, with a current account, a cash ISA, a pension and a credit card. No student
 * loan, so renting does not look worse off than owning (owner, 16 December 2026).
 * Homeowner: a repayment mortgage on a modest home, cash savings, a pension, a credit card and a
 * personal loan.
 */
export const SAMPLE_HOUSEHOLDS: Record<SampleHouseholdKey, SampleHousehold> = {
  renter: {
    key: "renter",
    label: "Renting",
    description: "Renting in England on £35,000 a year, with savings, a pension and a card.",
    fixture: sampleRenter,
    pensionEmployerPercent: 4,
  },
  homeowner: {
    key: "homeowner",
    label: "Paying a mortgage",
    description:
      "Paying a mortgage in England on £35,000 a year, with savings, a pension, a card and a loan.",
    fixture: sampleHomeowner,
    pensionEmployerPercent: 4,
  },
};

export {
  SAMPLE_SELF_EMPLOYED_RECORDS,
  SAMPLE_SELF_EMPLOYED_TAX_YEAR,
  sampleSelfEmployedFigures,
} from "./sample-households/self-employed.js";
export type { SampleSelfEmployedFigures } from "./sample-households/self-employed.js";
