/**
 * The figures behind the cards a person can add to Home, on their own entry
 * (`@flump/finance-engine/home-extra-cards`). Each one comes from the selector its own page uses,
 * so a card never disagrees with that page.
 */
export { selectAccountCards, selectHomeExtraCards } from "./select.js";
export type { AccountCard, HomeExtraCardFigures, HomeExtraCardRows } from "./types.js";
