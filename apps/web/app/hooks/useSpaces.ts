import { featureAllowedInCountry, isPageEnabled } from "@flump/api-contract";
import { createContext, useContext } from "react";
import { useLocation } from "react-router";
import { BUSINESS_ROUTE } from "~/components/navigation/navConfig";
import type { RolloutFeatures } from "~/utils/rollout";

export interface SpaceProfile {
  enabledPages?: Array<string> | null;
  country?: string | null;
}

const isBusinessPath = (pathname: string): boolean =>
  pathname === BUSINESS_ROUTE || pathname.startsWith(`${BUSINESS_ROUTE}/`);

/** Its area is known to be open to them, in a country that has it. */
const isBusinessOpen = (
  profile: SpaceProfile | null | undefined,
  features: RolloutFeatures,
): boolean =>
  features?.includes("business") === true && featureAllowedInCountry("business", profile?.country);

/**
 * Whether this person can have a business: its area is known to be open to them, their country
 * has it and they have it on. Never while the flags are unknown, as nobody chose a closed area.
 */
export const hasBusinessSpace = (
  profile: SpaceProfile | null | undefined,
  features: RolloutFeatures,
): boolean => isBusinessOpen(profile, features) && isPageEnabled(profile?.enabledPages, "business");

/** Whether the page's frame needs the name: for the switch, or on a page of the business itself. */
export const needsBusinessName = (
  profile: SpaceProfile | null | undefined,
  features: RolloutFeatures,
  pathname: string,
): boolean =>
  hasBusinessSpace(profile, features) ||
  (isBusinessOpen(profile, features) && isBusinessPath(pathname));

export interface BusinessSpace {
  /** The person has Business on and has set one up (`hasBusinessSpace`, and a name). */
  canSwitch: boolean;
  /** Null when it could not be read: the switch then says "Business". */
  businessName: string | null;
}

/** Provided by the app shell. Outside it, as in stories and component tests, there is no business. */
export const BusinessSpaceContext = createContext<BusinessSpace>({
  canSwitch: false,
  businessName: null,
});

export interface Spaces extends BusinessSpace {
  /** The page is the business's, so the menus are too. */
  inBusiness: boolean;
  /**
   * The page belongs to a named business that is switched off in Settings. No menu lists its pages
   * and what is saved in them is still there, so the frame links them to each other.
   */
  switchedOffHere: boolean;
}

/**
 * Personal or business (owner, 24 December 2026). The address alone decides which: nothing is
 * remembered, so a link, Back or a second tab always shows the menus that go with its page.
 */
export function useSpaces(): Spaces {
  const { pathname } = useLocation();
  const space = useContext(BusinessSpaceContext);
  const here = isBusinessPath(pathname);
  return {
    ...space,
    inBusiness: space.canSwitch && here,
    switchedOffHere: !space.canSwitch && here && space.businessName !== null,
  };
}
