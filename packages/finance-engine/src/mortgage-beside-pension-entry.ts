/**
 * "Overpay beside a pension" on its own (`@flump/finance-engine/mortgage-beside-pension`), so the
 * Mortgage page on web and the phone load it only with the tool. It reaches the take-home core and
 * the pension page's saved facts, but no tax vector catalogue.
 */
export {
  MORTGAGE_BESIDE_PENSION_START,
  type MortgageBesidePension,
  type MortgageBesidePensionGap,
  type MortgageBesidePensionSaved,
  PENSION_GROWTH_RANGE_PCT,
  PENSION_RELIEF_MINIMUM_GBP,
  type PensionPayIn,
  type PensionSide,
  SACRIFICE_LIMIT_GBP,
  pensionPayInChoices,
  selectMortgageBesidePension,
  withdrawalTaxChoices,
} from "./mortgage-beside-pension.js";
