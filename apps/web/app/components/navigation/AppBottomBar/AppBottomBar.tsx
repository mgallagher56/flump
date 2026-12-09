import { MobileBottomBar } from "@repo/ui";
import { useMemo } from "react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import { useResponsive } from "~/context/ResponsiveContext";
import { buildBottomBarItems, findActiveBottomBarKey, MORE_NAV_KEY } from "../buildNavManifest";
import { createRenderNavLink } from "../renderNavLink";

export interface AppBottomBarProps {
  user?: unknown;
  /** Overrides the More button action (defaults to toggling the mobile drawer). */
  onMoreClick?: () => void;
}

/**
 * The app's bottom bar, built on the @repo/ui MobileBottomBar. Signed-in users get it everywhere
 * (the shell reserves its space); signed-out visitors never see it. Below the nav breakpoint it is
 * the only navigation control (the header drops its menu button): "More" opens the navigation
 * drawer (Debt lives there).
 */
export const AppBottomBar: FC<AppBottomBarProps> = ({ user, onMoreClick }) => {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const { toggleMobileDrawer, isMobileDrawerOpen } = useResponsive();

  const items = useMemo(() => buildBottomBarItems(t), [t]);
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
      activeKey={findActiveBottomBarKey(pathname)}
      items={items}
      label="Main navigation"
      renderLink={renderLink}
    />
  );
};
