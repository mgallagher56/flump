import { MobileBottomBar } from "@repo/ui";
import { useMemo } from "react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import { useResponsive } from "~/context/ResponsiveContext";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { buildBottomBarItems, findActiveBottomBarKey, MORE_NAV_KEY } from "../buildNavManifest";
import { bottomBarTabs, DEFAULT_BOTTOM_BAR_TABS } from "../navConfig";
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
 * (the shell reserves its space); signed-out visitors never see it. Below the nav breakpoint it is
 * the only navigation control (the header drops its menu button): "More" opens the navigation
 * drawer (Debt lives there).
 */
export const AppBottomBar: FC<AppBottomBarProps> = ({ user, profile, onMoreClick }) => {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const { toggleMobileDrawer, isMobileDrawerOpen } = useResponsive();

  // A missing profile keeps the default bar, like the mobile app's.
  const features = useRolloutFeatures();
  const tabs = useMemo(
    () => (user && profile ? bottomBarTabs(profile, features) : DEFAULT_BOTTOM_BAR_TABS),
    [user, profile, features],
  );
  const items = useMemo(() => buildBottomBarItems(t, tabs), [t, tabs]);
  const renderLink = useMemo(
    () =>
      createRenderNavLink({
        buttonKey: MORE_NAV_KEY,
        buttonLabel: "More pages",
        buttonExpanded: isMobileDrawerOpen,
        buttonControls: "mobile-nav-drawer",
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
