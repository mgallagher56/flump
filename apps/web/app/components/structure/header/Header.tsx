import {
  AreaTabs,
  HomeLogo,
  ThemeToggle,
  TopBar,
  topBarOptionalAction,
  useSlidingMarker,
} from "@repo/ui";
import { Suspense, useCallback, useMemo, useRef, useState } from "react";
import type { FC, ReactElement } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import AccountsLink from "~/components/navigation/AccountsLink/AccountsLink";
import { AddButton } from "~/components/navigation/AddButton/AddButton";
import { ALL_FEATURES_ID } from "~/components/navigation/AllFeatures/allFeaturesId";
import { AllFeaturesButton } from "~/components/navigation/AllFeaturesButton/AllFeaturesButton";
import AvatarMenu from "~/components/navigation/AvatarMenu/AvatarMenu";
import {
  areaTabsFor,
  businessTabs,
  buildNavManifest,
  findActiveAreaKey,
  isUnder,
  profileTabs,
  topBarItems,
} from "~/components/navigation/buildNavManifest";
import { renderHomeLogoLink } from "~/components/navigation/renderHomeLogoLink";
import { createRenderNavLink } from "~/components/navigation/renderNavLink";
import { SpaceSwitchSlot } from "~/components/navigation/SpaceSwitch/SpaceSwitchSlot";
import UserLogin from "~/components/navigation/UserLogin/UserLogin";
import { useResponsive } from "~/context/ResponsiveContext";
import { LazyExampleBar } from "~/features/example/lazyExample";
import { useCodeOnOpen } from "~/hooks/useCodeOnOpen";
import { useExample } from "~/hooks/useExample";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useRootUser } from "~/hooks/useRootUser";
import { useSpaces } from "~/hooks/useSpaces";
import { useUserProfile } from "~/hooks/useUserProfile";
import { useThemeContext } from "~/ThemeContext";
import { areaFor, hasOrbs } from "~/utils/areaFor";
import { isFeatureOn } from "~/utils/rollout";

import { compactOnly, notBesideSideMenu, wideOnly, exampleBarComing } from "./Header.styles";
import PauseMotionButton from "./PauseMotionButton/PauseMotionButton";

// Closed until a menu button opens them, so their code stays out of every page's first load
// (`scripts/check-web-weight.ts`). Phones fetch it once the page has drawn, as More is always there.
const loadGrid = async () => ({
  Grid: (await import("~/components/navigation/AllFeatures/AllFeatures")).AllFeatures,
});
const loadDrawer = async () => ({
  Drawer: (await import("./MobileNavDrawer/MobileNavDrawer")).default,
});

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
  const example = useExample();
  const { canSwitch, inBusiness, switchedOffHere } = useSpaces();
  const { pathname } = useLocation();
  // On phones the top bar keeps its menu button beside the bottom bar's More (owner ruling
  // 2026-11-14): both open the same grid of every page.
  const { isMobile, isMobileDrawerOpen, setMobileDrawerOpen } = useResponsive();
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
        business: inBusiness,
        hasBusiness: canSwitch,
        t,
      }),
    [user, profile.enabledPages, profile.country, features, canSwitch, inBusiness, t],
  );
  const renderLink = useMemo(() => createRenderNavLink(), []);
  const areas = useMemo(() => topBarItems(items), [items]);
  const activeKey = findActiveAreaKey(items, pathname);
  const ownTabs = useMemo(
    () => (user && !example ? profileTabs(t, pathname) : undefined),
    [user, example, t, pathname],
  );
  const areaTabs = useMemo(
    () => ownTabs ?? (switchedOffHere ? businessTabs(t) : areaTabsFor(t, items, pathname)),
    [ownTabs, t, items, pathname, switchedOffHere],
  );
  const linksRef = useRef<HTMLUListElement>(null);
  useSlidingMarker(linksRef, {
    selector: ':scope > li > [aria-current="page"]',
    current: activeKey,
  });
  // Only where the page header's orbs move (every area but Settings and onboarding); on a page
  // with no page header the button hides itself in CSS before paint.
  const showPause = hasOrbs(areaFor(pathname));

  // One open state for both openers (this menu button and the bottom bar's More).
  const handleOpenChange = useCallback(
    (next: boolean) => {
      setMobileDrawerOpen(next);
      setLocalDrawerOpen(next);
    },
    [setMobileDrawerOpen],
  );
  const handleCloseDrawer = useCallback(() => handleOpenChange(false), [handleOpenChange]);
  const allFeatures = useCodeOnOpen(loadGrid, {
    open: Boolean(user) && drawerOpen,
    ahead: Boolean(user) && isMobile,
    onFailed: handleCloseDrawer,
  });
  const signedOutMenu = useCodeOnOpen(loadDrawer, {
    open: !user && drawerOpen,
    ahead: !user && isMobile,
    onFailed: handleCloseDrawer,
  });

  return (
    <>
      <TopBar
        banner={
          example ? (
            <Suspense fallback={<div className={exampleBarComing()} />}>
              <LazyExampleBar />
            </Suspense>
          ) : undefined
        }
        controls="many"
        actions={
          <>
            {showPause && <PauseMotionButton />}
            {/* The business has three pages, all beside the button already. */}
            {!!user && !inBusiness && <AllFeaturesButton />}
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
            {!!user && !inBusiness && (
              <AccountsLink comingSoon={!isFeatureOn(features, "accountsList")} />
            )}
            {/* An example has no profile, settings or sign-out: All features has what it does have. */}
            {!!user && !example && <AvatarMenu user={user} />}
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
        logo={canSwitch ? <SpaceSwitchSlot /> : <HomeLogo renderLink={renderHomeLogoLink} />}
        menuControls={user ? ALL_FEATURES_ID : "mobile-nav-drawer"}
        menuExpanded={drawerOpen}
        // One menu at each width, never two (owner, 18 Dec 2026): the inline links wait for
        // navWide, where every group fits. Below it tablets keep the side menu open beside the page
        // (owner, 23 Dec 2026), and phones, and anyone signed out, have the menu button.
        linksFrom="wide"
        listRef={linksRef}
        menuBelow={user ? "inline" : "wide"}
        // On the left, as the tablets' side menu is (owner, 24 Dec 2026).
        menuSide="start"
        menuLabel="Open navigation menu"
        navLabel="Primary"
        renderLink={renderLink}
        onMenuClick={() => handleOpenChange(!drawerOpen)}
      />
      {/* The area's pages, in place of a menu under its name (owner, 23 Dec 2026). */}
      {areaTabs && (
        <AreaTabs
          activeKey={areaTabs.items.find((page) => isUnder(pathname, page.href))?.key}
          // The side menu lists an area's pages itself, but not these.
          className={ownTabs || switchedOffHere ? undefined : notBesideSideMenu()}
          items={areaTabs.items}
          // A new area is a new row, so its line does not slide in from the last one's place.
          key={areaTabs.label}
          label={`${areaTabs.label} pages`}
          renderLink={renderLink}
        />
      )}
      {user && allFeatures && (
        <allFeatures.Grid open={drawerOpen} onOpenChange={handleOpenChange} />
      )}
      {!user && signedOutMenu && (
        <signedOutMenu.Drawer isOpen={drawerOpen} onClose={handleCloseDrawer} />
      )}
    </>
  );
};

export default Header;
