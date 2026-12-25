import { AreaTabs } from "@repo/ui";
import { useMemo } from "react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import { useExample } from "~/hooks/useExample";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useRootUser } from "~/hooks/useRootUser";
import { useSpaces } from "~/hooks/useSpaces";
import { useUserProfile } from "~/hooks/useUserProfile";
import {
  areaTabsFor,
  businessTabs,
  isUnder,
  profileTabs,
  toolsAndGuidesItem,
} from "../buildNavManifest";
import { SETTINGS_ROUTE } from "../navConfig";
import { createRenderNavLink } from "../renderNavLink";
import { useNavItems } from "../useNavItems";
import { areaPages } from "./AreaPages.styles";

const renderLink = createRenderNavLink();

/**
 * The pages of the area in view, as a row above the page. On tablets it shows only while the side
 * menu is collapsed to one icon an area, when it is the one way to an area's other pages; Tools and
 * guides, which has no place in the top bar, has a row there alone (owner, 25 December 2026).
 * Profile and Settings keep theirs at every width.
 */
export const AreaPages: FC = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const signedIn = Boolean(useRootUser());
  const { profile } = useUserProfile();
  const features = useRolloutFeatures();
  const { inBusiness, switchedOffHere } = useSpaces();
  const example = useExample();
  const items = useNavItems();
  const ownTabs = useMemo(
    () => (signedIn && !example ? profileTabs(t, pathname) : undefined),
    [signedIn, example, t, pathname],
  );
  const inArea = useMemo(
    () => (switchedOffHere ? businessTabs(t) : areaTabsFor(t, items, pathname)),
    [t, items, pathname, switchedOffHere],
  );
  const inTools = useMemo(
    () =>
      signedIn && !inBusiness
        ? areaTabsFor(t, [toolsAndGuidesItem(t, features, profile.country)], pathname)
        : undefined,
    [t, signedIn, inBusiness, features, profile.country, pathname],
  );
  const area = ownTabs ?? inArea ?? inTools;
  if (!area) {
    return null;
  }
  return (
    <AreaTabs
      activeKey={area.items.findLast((page) => isUnder(pathname, page.href))?.key}
      className={areaPages({
        show: ownTabs || switchedOffHere ? "always" : inArea ? "unlessMenuOpen" : "besideIcons",
      })}
      items={area.items}
      // A new area is a new row, so its line does not slide in from the last one's place.
      key={area.label}
      label={`${area.label} pages`}
      narrow={isUnder(pathname, SETTINGS_ROUTE)}
      renderLink={renderLink}
    />
  );
};
