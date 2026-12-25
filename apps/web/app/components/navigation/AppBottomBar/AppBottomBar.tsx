import { MobileBottomBar } from "@repo/ui";
import { useMemo } from "react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import { useResponsive } from "~/context/ResponsiveContext";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useSpaces } from "~/hooks/useSpaces";
import { ALL_FEATURES_ID } from "../AllFeatures/allFeaturesId";
import { buildBottomBarItems, findActiveBottomBarKey, MORE_NAV_KEY } from "../buildNavManifest";
import { bottomBarTabs, BUSINESS_BAR_TABS, DEFAULT_BOTTOM_BAR_TABS } from "../navConfig";
import type { PhoneBarProfile } from "../navConfig";
import { createRenderNavLink } from "../renderNavLink";

export interface AppBottomBarProps {
  user?: unknown;
  /**
   * The signed-in profile: its `phoneTabs` pick the three tabs between Home and More (Settings,
   * General), and its switched-off pages are skipped. Without it the bar shows the default tabs.
   */
  profile?: PhoneBarProfile | null;
  /** Overrides the More button action (defaults to toggling the mobile drawer). */
  onMoreClick?: () => void;
}

/**
 * The app's bottom bar, built on the @repo/ui MobileBottomBar. Signed-in users get it everywhere
 * (the shell reserves its space); signed-out visitors never see it. "More" opens the grid of every page (`AllFeatures`), as the header's menu button does.
 */
export const AppBottomBar: FC<AppBottomBarProps> = ({ user, profile, onMoreClick }) => {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const { toggleMobileDrawer, isMobileDrawerOpen } = useResponsive();

  // A missing profile keeps the default bar, like the mobile app's.
  const features = useRolloutFeatures();
  const { inBusiness } = useSpaces();
  const tabs = useMemo(() => {
    if (inBusiness) {
      return BUSINESS_BAR_TABS;
    }
    return user && profile ? bottomBarTabs(profile, features) : DEFAULT_BOTTOM_BAR_TABS;
  }, [inBusiness, user, profile, features]);
  const items = useMemo(() => buildBottomBarItems(t, tabs), [t, tabs]);
  const renderLink = useMemo(
    () =>
      createRenderNavLink({
        buttonKey: MORE_NAV_KEY,
        buttonLabel: "More pages",
        buttonExpanded: isMobileDrawerOpen,
        buttonControls: ALL_FEATURES_ID,
        onButtonClick: onMoreClick ?? toggleMobileDrawer,
      }),
    [isMobileDrawerOpen, onMoreClick, toggleMobileDrawer],
  );

  if (!user) {
    return null;
  }

  return (
    <MobileBottomBar
      activeKey={findActiveBottomBarKey(pathname, tabs)}
      items={items}
      label="Main navigation"
      renderLink={renderLink}
    />
  );
};
