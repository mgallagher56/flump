import { isPageEnabled } from "./areas.js";
import type { EnabledKey } from "./areas.js";
import { featureAllowedInCountry, usesUkRules } from "./countries.js";
import type { FeatureKey } from "./features.js";

/** What has to be open before a card or a chart on Home can be offered. */
export interface HomeAreaRule {
  /** The area its figures belong to. */
  area: FeatureKey;
  /** The person's own switch that shows or hides that area. */
  onWith?: EnabledKey;
  /** Worked out with UK rules, though its area is not. */
  ukOnly?: true;
}

export interface HomeAreaAccess {
  /** The areas open to the person. */
  features: ReadonlyArray<FeatureKey>;
  enabledPages?: ReadonlyArray<string> | null;
  country?: string | null;
}

/** Whether an area is open to this person, on for them, and in their country. */
export const isAreaOpen = (
  { area, onWith, ukOnly }: HomeAreaRule,
  { features, enabledPages, country }: HomeAreaAccess,
): boolean =>
  features.includes(area) &&
  featureAllowedInCountry(area, country) &&
  (!ukOnly || usesUkRules(country)) &&
  (onWith === undefined || isPageEnabled(enabledPages, onWith));
