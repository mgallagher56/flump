/**
 * What a change in contributions does to the pot, on web's Pension page (`PensionTakeHomeEffect`)
 * and the phone's (`ContributionWhatIf`). Its own file because it reads the engine's pension
 * assumptions: `pension.ts` is loaded by pages with no pension estimate (Accounts and its forms),
 * which must not load the pension and tax code with it.
 */
import {
  POT_EFFECT_GROWTH_PERCENT,
  POT_EFFECT_INFLATION_PERCENT,
  POT_EFFECT_YEARS,
} from "@flump/finance-engine/pension";
import { formatEstimate } from "@flump/finance-engine/savings";
import { pounds } from "./pension.js";

/** The pot row's label: "Your pot after 10 years". */
export const potChangeLabel = `Your pot after ${POT_EFFECT_YEARS} years`;

/** "~£13,900 more" or "~£13,900 less". */
export const potChangeValue = (change: number) =>
  `${formatEstimate(Math.abs(change), pounds)} ${change < 0 ? "less" : "more"}`;

/** What the pot figure assumes, beside it. */
export const potChangeBasis = `The pot figure is in today's money, if investments grow ${POT_EFFECT_GROWTH_PERCENT}% a year before inflation of ${POT_EFFECT_INFLATION_PERCENT}% and before charges.`;
