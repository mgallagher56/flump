import { HomeLogo, IconTile, NavDrawer } from "@repo/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router";
import { menuRow } from "~/components/navigation/AppMenu/AppMenu.styles";
import { isUnder, navLabel } from "~/components/navigation/buildNavManifest";
import { SIGNED_OUT_NAV_ROUTES } from "~/components/navigation/navConfig";
import { renderHomeLogoLink } from "~/components/navigation/renderHomeLogoLink";
import UserLogin from "~/components/navigation/UserLogin/UserLogin";
import { footerRow } from "./MobileNavDrawer.styles";

interface MobileNavDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * The signed-out menu below navWide: Home, the pages that need no account and the sign-in links, in
 * the shared `NavDrawer` (modal behaviour lives in `@repo/ui`). Signed in, the same buttons open the grid of every page
 * (`AllFeatures`). The theme switch lives in the top bar at every width.
 */
const MobileNavDrawer: FC<MobileNavDrawerProps> = ({ isOpen, onClose }) => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  return (
    <NavDrawer
      isOpen={isOpen}
      logo={<HomeLogo decorative renderLink={renderHomeLogoLink} />}
      onClose={onClose}
      side="left"
      footer={
        <div className={footerRow()}>
          <UserLogin />
        </div>
      }
    >
      {SIGNED_OUT_NAV_ROUTES.map(({ key, label, route = "/", icon }) => {
        const current = isUnder(pathname, route);
        return (
          <Link
            key={key}
            aria-current={current ? "page" : undefined}
            className={menuRow({ current })}
            to={route}
            onClick={onClose}
          >
            <IconTile icon={icon} size={24} tone="teal" />
            {navLabel(t, label ?? key)}
          </Link>
        );
      })}
    </NavDrawer>
  );
};

export default MobileNavDrawer;
