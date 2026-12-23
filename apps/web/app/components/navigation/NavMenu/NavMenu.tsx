import { IconTile } from "@repo/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { NavLink } from "react-router";
import { navLabel } from "../buildNavManifest";
import ComingSoonTag from "../ComingSoonTag/ComingSoonTag";
import type { NavRouteItem } from "../navConfig";
import {
  linkIcon,
  mobileLink,
  mobileMenuContainer,
  mobileSection,
  mobileSectionHeading,
} from "./NavMenu.styles";

export type { NavRouteItem };

interface NavMenuProps {
  routes?: Array<NavRouteItem>;
  onNavigate?: () => void;
  /**
   * Where a group or row is left out, so nothing is listed twice. "navCollapsed" for
   * one the phone bottom bar shows; "navInline" for one shown elsewhere from the nav breakpoint (the
   * web drawer uses it only for footer rows, as the header's Accounts link).
   */
  hideAt?: (item: NavRouteItem) => DrawerHide | undefined;
}

/** Where the drawer leaves a group or row out (see `hideAt`). */
export type DrawerHide = "navInline" | "navCollapsed";

const NavMenuLink: FC<{
  item: NavRouteItem & { route: string };
  hide?: DrawerHide;
  onClick?: () => void;
}> = ({ item, hide, onClick }) => {
  const { t } = useTranslation();
  return (
    <NavLink
      className={({ isActive }) => mobileLink({ active: isActive, hide })}
      end={item.route === "/"}
      to={item.route}
      onClick={onClick}
    >
      {item.icon && (
        <span className={linkIcon()}>
          <IconTile icon={item.icon} size={24} tone="teal" />
        </span>
      )}
      {navLabel(t, item.label ?? item.key)}
      {item.comingSoon && <ComingSoonTag />}
    </NavLink>
  );
};

/** The drawer's list of pages: each area a labelled group of links, a single page a link. */
const NavMenu: FC<NavMenuProps> = ({ routes, onNavigate, hideAt }) => {
  const { t } = useTranslation();
  const link = (item: NavRouteItem) =>
    item.route ? (
      <NavMenuLink
        hide={hideAt?.(item)}
        item={{ ...item, route: item.route }}
        key={item.key}
        onClick={onNavigate}
      />
    ) : null;
  return (
    <div className={mobileMenuContainer()} data-testid="nav-menu-mobile" id="nav-menu-mobile">
      {routes?.map((route) =>
        route.children && route.children.length > 0 ? (
          <div
            key={route.key}
            aria-labelledby={`nav-group-${route.key}`}
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a labelled group of links, not a fieldset or a landmark.
            role="group"
            className={mobileSection({ hide: hideAt?.(route) })}
          >
            <div className={mobileSectionHeading()} id={`nav-group-${route.key}`}>
              {navLabel(t, route.label ?? route.key)}
            </div>
            {route.children.map(link)}
          </div>
        ) : (
          link(route)
        ),
      )}
    </div>
  );
};

export default NavMenu;
