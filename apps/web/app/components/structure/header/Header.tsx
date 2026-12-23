import {
  AreaTabs,
  HomeLogo,
  ThemeToggle,
  TopBar,
  topBarOptionalAction,
  useSlidingMarker,
} from "@repo/ui";
import { useCallback, useMemo, useRef, useState } from "react";
import type { FC, ReactElement } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import AccountsLink from "~/components/navigation/AccountsLink/AccountsLink";
import { AddButton } from "~/components/navigation/AddButton/AddButton";
import { AllFeaturesButton } from "~/components/navigation/AllFeaturesButton/AllFeaturesButton";
import AvatarMenu from "~/components/navigation/AvatarMenu/AvatarMenu";
import {
  areaTabsFor,
  buildNavManifest,
  findActiveAreaKey,
  findActiveNavKey,
  topBarItems,
} from "~/components/navigation/buildNavManifest";
import { renderHomeLogoLink } from "~/components/navigation/renderHomeLogoLink";
import { createRenderNavLink } from "~/components/navigation/renderNavLink";
import UserLogin from "~/components/navigation/UserLogin/UserLogin";
import { useResponsive } from "~/context/ResponsiveContext";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useRootUser } from "~/hooks/useRootUser";
import { useUserProfile } from "~/hooks/useUserProfile";
import { useThemeContext } from "~/ThemeContext";
import { areaFor, hasOrbs } from "~/utils/areaFor";
import { isFeatureOn } from "~/utils/rollout";

import { compactOnly, wideOnly } from "./Header.styles";
import MobileNavDrawer from "./MobileNavDrawer/MobileNavDrawer";
import PauseMotionButton from "./PauseMotionButton/PauseMotionButton";

interface HeaderProps {
  /** Kept for callers and stories; the header lays itself out with the shared nav conditions. */
  isMobile?: boolean;
  variant?: "desktop" | "mobile";
}

const Header: FC<HeaderProps> = (): ReactElement<FC> => {
  // The root loader's user from any route, including the root error boundary; in the browser it
  // keeps the last known user when a failed data request dropped the root data (P17).
  const user = useRootUser();
  const { profile } = useUserProfile();
  const features = useRolloutFeatures();
  const { pathname } = useLocation();
  // Below navWide (phones and tablets) the top bar keeps its menu button, beside the phone's bottom
  // bar where that shows (owner ruling 2026-11-14): both open the same drawer.
  const { isMobileDrawerOpen, setMobileDrawerOpen } = useResponsive();
  const [localDrawerOpen, setLocalDrawerOpen] = useState(false);

  const drawerOpen = isMobileDrawerOpen || localDrawerOpen;

  const { t } = useTranslation();
  const { preference, setPreference } = useThemeContext();
  const items = useMemo(
    () =>
      buildNavManifest({
        signedIn: !!user,
        enabledPages: profile.enabledPages || [],
        features,
        country: profile.country,
        t,
      }),
    [user, profile.enabledPages, profile.country, features, t],
  );
  const renderLink = useMemo(() => createRenderNavLink(), []);
  const areas = useMemo(() => topBarItems(items), [items]);
  const activeKey = findActiveAreaKey(items, pathname);
  const areaTabs = useMemo(() => areaTabsFor(t, items, pathname), [t, items, pathname]);
  const linksRef = useRef<HTMLUListElement>(null);
  useSlidingMarker(linksRef, {
    selector: ':scope > li > [aria-current="page"]',
    current: activeKey,
  });
  // Only where the page header's orbs move (every area but Settings and onboarding); on a page
  // with no page header the button hides itself in CSS before paint.
  const showPause = hasOrbs(areaFor(pathname));

  // One open state for both openers (this menu button and the bottom bar's More).
  const handleToggleDrawer = () => {
    const next = !drawerOpen;
    setMobileDrawerOpen(next);
    setLocalDrawerOpen(next);
  };

  const handleCloseDrawer = useCallback(() => {
    setMobileDrawerOpen(false);
    setLocalDrawerOpen(false);
  }, [setMobileDrawerOpen]);

  return (
    <>
      <TopBar
        controls="many"
        actions={
          <>
            {showPause && <PauseMotionButton />}
            {!!user && <AllFeaturesButton />}
            {!!user && <AddButton />}
            {/* One 44px button up to navRoomy; from there the three-way switch shows. */}
            <ThemeToggle
              className={compactOnly()}
              id="theme-toggle-compact"
              onChange={setPreference}
              preference={preference}
              variant="cycle"
            />
            <div className={wideOnly()}>
              <ThemeToggle onChange={setPreference} preference={preference} />
            </div>
            {/* Accounts is the data every area reads, not a menu area (owner, 12 Dec 2026). */}
            {!!user && <AccountsLink comingSoon={!isFeatureOn(features, "accountsList")} />}
            {!!user && <AvatarMenu user={user} />}
            {!user && (
              // On a small phone at large text the bar has no room for it; the menu offers it too.
              <div className={topBarOptionalAction()}>
                <UserLogin signUp="fromSm" />
              </div>
            )}
          </>
        }
        activeKey={activeKey}
        items={areas}
        // The logo never marks the current page: the inline "Home" or the phone's bottom bar
        // already does, and a second mark under the logo read as an underline (P46).
        logo={<HomeLogo renderLink={renderHomeLogoLink} />}
        menuControls="mobile-nav-drawer"
        menuExpanded={drawerOpen}
        // One menu at each width, never two (owner, 18 Dec 2026): below navWide the menu button
        // and its drawer hold every page and the inline links wait for navWide, where every group
        // fits. Links beside a menu button left the drawer's pages easy to miss, as on marketing (P72).
        linksFrom="wide"
        listRef={linksRef}
        menuBelow="wide"
        menuLabel="Open navigation menu"
        navLabel="Primary"
        renderLink={renderLink}
        onMenuClick={handleToggleDrawer}
      />
      {/* The area's pages, in place of a menu under its name (owner, 23 Dec 2026). */}
      {areaTabs && (
        <AreaTabs
          activeKey={findActiveNavKey(items, pathname)}
          items={areaTabs.items}
          // A new area is a new row, so its line does not slide in from the last one's place.
          key={areaTabs.label}
          label={`${areaTabs.label} pages`}
          renderLink={renderLink}
        />
      )}
      <MobileNavDrawer isOpen={drawerOpen} user={user} onClose={handleCloseDrawer} />
    </>
  );
};

export default Header;
