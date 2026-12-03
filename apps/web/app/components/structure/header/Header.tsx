import { HomeLogo, ThemeToggle, TopBar } from "@repo/ui";
import { useCallback, useMemo, useState } from "react";
import type { FC, ReactElement } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import AvatarMenu from "~/components/navigation/AvatarMenu";
import { buildNavManifest, findActiveNavKey } from "~/components/navigation/buildNavManifest";
import { isSandboxPath } from "~/components/navigation/navConfig";
import { renderHomeLogoLink } from "~/components/navigation/renderHomeLogoLink";
import { createRenderNavLink } from "~/components/navigation/renderNavLink";
import UserLogin from "~/components/navigation/UserLogin";
import { useResponsive } from "~/context/ResponsiveContext";
import { useRootUser } from "~/hooks/useRootUser";
import { useUserProfile } from "~/hooks/useUserProfile";
import { useThemeContext } from "~/ThemeContext";
import { areaFor, hasOrbs } from "~/utils/areaFor";
import { isPageEnabled } from "~/utils/pageConfig";

import { compactOnly, wideOnly } from "./Header.styles";
import MobileNavDrawer from "./MobileNavDrawer";
import PauseMotionButton from "./PauseMotionButton";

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
  const { pathname } = useLocation();
  const sandbox = !user && isSandboxPath(pathname);
  // Below the nav breakpoint (phones) the top bar always keeps its menu button, beside the bottom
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
        sandbox,
        enabledPages: profile.enabledPages || [],
        isPageEnabled,
        t,
      }),
    [user, sandbox, profile.enabledPages, t],
  );
  const renderLink = useMemo(() => createRenderNavLink(), []);
  const activeKey = findActiveNavKey(items, pathname);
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
        actions={
          <>
            {showPause && <PauseMotionButton />}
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
            {!!user && <AvatarMenu user={user} />}
            {!user && <UserLogin signUp={sandbox ? "never" : "fromSm"} />}
          </>
        }
        activeKey={activeKey}
        items={items}
        // The logo never marks the current page: the inline "Home" or the phone's bottom bar
        // already does, and a second mark under the logo read as an underline (P46).
        logo={<HomeLogo renderLink={renderHomeLogoLink} />}
        menuControls="mobile-nav-drawer"
        menuExpanded={drawerOpen}
        // Tablets keep the menu button: the groups live in the drawer until navWide.
        menuBelow="wide"
        menuLabel="Open navigation menu"
        navLabel="Primary"
        renderLink={renderLink}
        onMenuClick={handleToggleDrawer}
      />
      <MobileNavDrawer
        isOpen={drawerOpen}
        sandbox={sandbox}
        user={user}
        onClose={handleCloseDrawer}
      />
    </>
  );
};

export default Header;
