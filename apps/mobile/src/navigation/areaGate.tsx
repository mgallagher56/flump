import { featureAllowedInCountry } from "@flump/api-contract";
import { Stack } from "expo-router";
import { useState } from "react";
import type { ReactNode } from "react";
import { useFeaturesRead } from "../data/features";
import { AreaComingSoon } from "../screens/AreaComingSoon/AreaComingSoon";
import { Loading } from "../screens/Loading/Loading";
import { useOpenTab } from "./openTab";
import { isPageInClosedArea, pageArea } from "./pageSwitches";
import { pageTitleFor } from "./pageTitles";
import { usePhoneTabs } from "./phoneTabs";
import { useShell } from "./shell";

export interface AreaGateProps {
  /** The page as `flump://page/<key>` names it ("accounts", "savings", "connectAi"). */
  pageKey: string;
  /** Stacked pages set their header title here; a tab's title comes from the tab bar. */
  stacked?: boolean;
  children: ReactNode;
}

/**
 * Every way into a page in a rollout area goes through here (the stacked `page/<key>` route and the
 * Accounts, Budget and Pay tabs, which a link or the quick actions can open whatever the bar shows),
 * so a closed area's page is never drawn and never reads. Until the first flags read answers, such a
 * page waits (a titled progress indicator), unless it already shows; in a closed area it says it is
 * coming soon (owner choice, 16 December 2026), as web's menus mark it, or, outside the UK in an area
 * that works from UK rules, that it is only for the UK. Offline nothing is read, so saved flags decide.
 */
export function AreaGate({ pageKey, stacked = false, children }: AreaGateProps) {
  const { features, profile } = usePhoneTabs();
  const country = profile.data?.country;
  const flags = useFeaturesRead({ enabled: !useShell().offline });
  const openTab = useOpenTab();
  const [shownPage, setShownPage] = useState<string | null>(null);
  const area = pageArea(pageKey);
  if (area === undefined) {
    return children;
  }
  const title = stacked ? <Stack.Screen options={{ title: pageTitleFor(pageKey) ?? "" }} /> : null;
  if (flags.waiting && shownPage !== pageKey) {
    return (
      <>
        {title}
        <Loading />
      </>
    );
  }
  if (isPageInClosedArea(pageKey, { features, country })) {
    return (
      <>
        {title}
        <AreaComingSoon
          area={area}
          ukOnly={!featureAllowedInCountry(area, country)}
          onGo={() => openTab("/more")}
        />
      </>
    );
  }
  if (shownPage !== pageKey) {
    setShownPage(pageKey);
  }
  return children;
}

/**
 * Whether `pageKey`'s area is known to be closed to this person. A tab that takes a one-off request
 * in its link (`/budget?setup=common`, `/pay?edit=1`) drops it while closed, so it never opens out
 * of the blue once the area opens.
 */
export function useAreaClosed(pageKey: string): boolean {
  const { features, profile } = usePhoneTabs();
  const country = profile.data?.country;
  return isPageInClosedArea(pageKey, { features, country });
}
