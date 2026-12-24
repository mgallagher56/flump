import { AI_CONNECTION } from "./aiConnection";
import { MONEY_AREAS } from "./featureAreas";
import type { FeatureSummary } from "./featureAreas";
import { FEATURES_INDEX_LINK } from "./featureLinks";

/** The five areas, then the AI connection: the order of the Features menu and the features page. */
export const FEATURES: ReadonlyArray<FeatureSummary> = [...MONEY_AREAS, AI_CONNECTION];

/** The "Flump features" page (D1: never "What Flump covers"). */
export const FEATURES_INDEX = {
  ...FEATURES_INDEX_LINK,
  heading: "Everything Flump does",
  lead: "You add your figures once. Flump shows your net worth, what is left over each month, your income, your savings and what you owe.",
  hint: "Select a line to read a little more.",
  meta: {
    title: "Flump features | Flump",
    description:
      "Every Flump feature is listed by area: accounts, budget, income, savings and retirement, debt and borrowing, and Connect AI.",
  },
} as const;
