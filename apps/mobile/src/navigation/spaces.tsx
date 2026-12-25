import { router, usePathname, useSegments } from "expo-router";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { SpaceSwitch } from "../components/SpaceSwitch/SpaceSwitch";
import type { Space } from "../components/SpaceSwitch/SpaceSwitch";
import { useBusiness } from "../data/business";
import { useFeaturesRead } from "../data/features";
import { isAreaOpen, isMoreRowListed } from "./pageSwitches";
import { usePhoneTabs } from "./phoneTabs";
import { useShell } from "./shell";

interface BusinessSpace {
  businessName: string | null;
  /** The first read is still on its way, so a null name is not known to be none. */
  waiting: boolean;
  /**
   * The pages, or for someone with Business on the business, are being read with no answer yet.
   * False once a try fails, during its retries, or takes `MENU_WAIT_MS`. One value from one render:
   * a reader that asked for the pages itself could see them known before this says the business is
   * being read.
   */
  menuWaiting: boolean;
}

/**
 * The name of the person's business, once they have Business on and have set one up (owner,
 * 24 December 2026). Null before that, and while the name is not known: Business is then one of the
 * Income pages, which is how it is set up, and there is no switch.
 */
const BusinessSpaceContext = createContext<BusinessSpace>({
  businessName: null,
  waiting: false,
  menuWaiting: false,
});

/**
 * The longest the menu waits for each of its two reads, the pages and then the business. A read can
 * hang for 15 seconds before it fails, and without its rows the menu goes nowhere: past this, rows
 * that may move as each answer comes are better than none.
 */
const MENU_WAIT_MS = 1000;

/** Whether a wait has gone on for `MENU_WAIT_MS`. Stays true: the menu waits only as it opens. */
function useWaitedLong(waiting: boolean): boolean {
  const [long, setLong] = useState(false);
  useEffect(() => {
    if (!waiting) {
      return;
    }
    const timer = setTimeout(() => setLong(true), MENU_WAIT_MS);
    return () => clearTimeout(timer);
  }, [waiting]);
  return long;
}

/** Inside the session gate. Asks for the business only for a person who has it on. */
export function SpacesProvider({ children }: { children: ReactNode }) {
  const { offline } = useShell();
  const { profile, features, waiting: tabsWaiting } = usePhoneTabs();
  const on = isMoreRowListed("business", profile.data?.enabledPages, {
    features,
    country: profile.data?.country,
  });
  const flags = useFeaturesRead({ enabled: !offline });
  const { data, isLoading, failureCount } = useBusiness({
    enabled: on && !offline,
  });
  const businessName = on ? (data?.business?.name ?? null) : null;
  // Not its retries: they can take most of a minute.
  const businessWaiting = !offline && on && isLoading && failureCount === 0;
  const tabsLate = useWaitedLong(tabsWaiting);
  const businessLate = useWaitedLong(businessWaiting);
  const menuWaiting = (tabsWaiting && !tabsLate) || (businessWaiting && !businessLate);
  const waiting = !offline && (flags.waiting || profile.isLoading || (on && isLoading));
  const space = useMemo(
    () => ({ businessName, waiting, menuWaiting }),
    [businessName, waiting, menuWaiting],
  );
  return <BusinessSpaceContext.Provider value={space}>{children}</BusinessSpaceContext.Provider>;
}

export interface Spaces extends BusinessSpace {
  /** There is a business to switch to. */
  hasBusiness: boolean;
}

export function useSpaces(): Spaces {
  const space = useContext(BusinessSpaceContext);
  return useMemo(() => ({ ...space, hasBusiness: space.businessName !== null }), [space]);
}

/**
 * Whether a business with a name is open here, also once Business is switched off in Settings: no
 * menu lists its pages then, and what is saved in them is still there. For its own pages only, as
 * it asks for the business. Never in a closed area.
 */
export function useBusinessSetUp(): boolean {
  const { offline } = useShell();
  const { features, profile } = usePhoneTabs();
  const open =
    features !== null && isAreaOpen({ features, country: profile.data?.country }, "business");
  const { data } = useBusiness({ enabled: open && !offline });
  return open && Boolean(data?.business);
}

/** The first part of a path is the business's. */
const isBusinessPath = (pathname: string): boolean =>
  pathname.split("/").find((part) => part !== "") === "business";

/**
 * Whether the menus are the business's. The page alone decides, as on web: nothing is remembered,
 * so a link or Back always shows the menus that go with its page.
 */
export function useInBusiness(): boolean {
  const { hasBusiness } = useSpaces();
  return isBusinessPath(usePathname()) && hasBusiness;
}

/** Goes to the other space's Home, with nothing piled up between the two. */
function useSwitchSpace(): (space: Space) => void {
  const segments = useSegments();
  const onTab = (segments as ReadonlyArray<string>).includes("(tabs)");
  return useCallback(
    (space: Space) => {
      if (space === "personal") {
        router.dismissTo("/");
        return;
      }
      // From the tablet's menu a page may be open over the tabs.
      if (!onTab) {
        router.dismissAll();
      }
      router.push("/business");
    },
    [onTab],
  );
}

/** The switch, for the header and the tablet's menu. Nothing until there is a business. */
export function SpaceSwitchHere({ current, compact }: { current: Space; compact?: boolean }) {
  const { businessName } = useSpaces();
  const onSwitch = useSwitchSpace();
  return businessName === null ? null : (
    <SpaceSwitch
      current={current}
      businessName={businessName}
      onSwitch={onSwitch}
      compact={compact}
    />
  );
}
