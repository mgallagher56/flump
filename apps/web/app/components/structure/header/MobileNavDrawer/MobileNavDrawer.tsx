import { LogOut } from "@flump/icons/web";
import { HomeLogo, IconTile, NavDrawer } from "@repo/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Form, Link, useLocation } from "react-router";
import { navLabel, TABLET_INLINE_KEYS } from "~/components/navigation/buildNavManifest";
import ComingSoonTag from "~/components/navigation/ComingSoonTag/ComingSoonTag";
import {
  ACCOUNTS_ROUTE,
  AUTH_NAV_ROUTES,
  bottomBarTabs,
  DEFAULT_BOTTOM_BAR_TABS,
  DRAWER_FOOTER_ROUTES,
  filterNavRoutes,
  HOME_NAV_ROUTE,
  PROFILE_ROUTE,
  SETTINGS_ROUTE,
} from "~/components/navigation/navConfig";
import type { BottomBarTab, NavRouteItem } from "~/components/navigation/navConfig";
import NavMenu from "~/components/navigation/NavMenu/NavMenu";
import type { DrawerHide } from "~/components/navigation/NavMenu/NavMenu";
import { renderHomeLogoLink } from "~/components/navigation/renderHomeLogoLink";
import UserLogin from "~/components/navigation/UserLogin/UserLogin";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUserProfile } from "~/hooks/useUserProfile";
import { isPageEnabled } from "~/utils/pageConfig";
import { isFeatureOn } from "~/utils/rollout";
import type { RolloutFeatures } from "~/utils/rollout";
import {
  footerGrid,
  footerGridLabel,
  footerGridLink,
  footerRow,
  signOutButton,
  signOutForm,
} from "./MobileNavDrawer.styles";

interface MobileNavDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  user?: unknown;
}

type FooterRowKey = (typeof DRAWER_FOOTER_ROUTES)[number]["key"];

/** `?tab=` names that open the Connect AI tab of Settings (the old name still works). */
const CONNECT_AI_TABS: ReadonlySet<string | null> = new Set(["connect-ai", "ai_connections"]);

const isUnder = (pathname: string, route: string) =>
  pathname === route || pathname.startsWith(`${route}/`);

/**
 * Which footer row is the current page: Accounts on any accounts page (the list, an account,
 * net worth history). Settings and Connect AI share `/app/settings`, so the tab
 * decides between them; a plain NavLink would mark both. Profile has no row of its own: it is
 * reached through Settings, so it marks Settings.
 */
export function currentFooterRow(pathname: string, search: string): FooterRowKey | undefined {
  if (isUnder(pathname, ACCOUNTS_ROUTE)) {
    return "accounts";
  }
  if (isUnder(pathname, "/tools")) {
    return "tools";
  }
  if (isUnder(pathname, PROFILE_ROUTE)) {
    return "settings";
  }
  if (!isUnder(pathname, SETTINGS_ROUTE)) {
    return undefined;
  }
  return CONNECT_AI_TABS.has(new URLSearchParams(search).get("tab")) ? "connectAi" : "settings";
}

/** The routes a bottom bar's tabs open. */
export const barRoutesOf = (tabs: ReadonlyArray<BottomBarTab>): ReadonlySet<string> =>
  new Set(tabs.map((tab) => tab.to));

const DEFAULT_BAR_ROUTES = barRoutesOf(DEFAULT_BOTTOM_BAR_TABS);

const inBar = (barRoutes: ReadonlySet<string>, route: NavRouteItem) =>
  route.route !== undefined && barRoutes.has(route.route);

/**
 * The phone drawer below the bottom bar: only what the bar does not show (owner ruling), so no
 * second list of the bar's tabs. A group keeps its pages the bar cannot reach (Self Assessment
 * under Pay). With no bar given it is the default bar's drawer, which the mobile More list mirrors.
 */
export function withoutBarPages(
  routes: Array<NavRouteItem>,
  barRoutes: ReadonlySet<string> = DEFAULT_BAR_ROUTES,
): Array<NavRouteItem> {
  return routes.flatMap((route) => {
    if (!route.children) {
      return inBar(barRoutes, route) ? [] : [route];
    }
    const children = route.children.filter((child) => !inBar(barRoutes, child));
    return children.length === 0 ? [] : [{ ...route, children }];
  });
}

const inlineOnTablet = (route: NavRouteItem) => TABLET_INLINE_KEYS.has(route.key);

/**
 * The signed-in drawer serves phones (beside the bottom bar) and tablets (beside the inline top
 * bar, with no bottom bar), and the person's phone tabs can differ from the tablet's inline pages.
 * So it lists every page either width needs and says where each is left out: below the nav
 * breakpoint where the phone bar shows it, from it where the tablet top bar shows it inline. A page
 * both show is left out altogether. With the default tabs it differs from `withoutBarPages` only in keeping Savings in the markup
 * for tablets, hidden below the nav breakpoint.
 */
export function drawerLayout(routes: Array<NavRouteItem>, barRoutes: ReadonlySet<string>) {
  const listed = routes.flatMap((route) => {
    if (!route.children) {
      return inBar(barRoutes, route) && inlineOnTablet(route) ? [] : [route];
    }
    if (!inlineOnTablet(route)) {
      return [route];
    }
    const children = route.children.filter((child) => !inBar(barRoutes, child));
    return children.length === 0 ? [] : [{ ...route, children }];
  });
  const hideAt = (item: NavRouteItem): DrawerHide | undefined => {
    if (inlineOnTablet(item)) {
      return "navInline";
    }
    const pages = item.children ?? [item];
    return pages.every((page) => inBar(barRoutes, page)) ? "navCollapsed" : undefined;
  };
  return { routes: listed, hideAt };
}

/** Footer rows the header shows from the nav breakpoint up (the Accounts link by the avatar). */
const IN_HEADER_FROM_NAV_INLINE: ReadonlySet<FooterRowKey> = new Set(["accounts"]);

/**
 * The footer rows by the same rule as the pages above them: a row is left out where the bar or the
 * header already shows it. Accounts shows in the header from the nav breakpoint, and in the phone
 * bar when the person picked it as a tab; where both hold it is left out altogether.
 */
export function drawerFooterRows(barRoutes: ReadonlySet<string>, features: RolloutFeatures = null) {
  return DRAWER_FOOTER_ROUTES.flatMap((row) => {
    // A row whose area is not open yet (rollout flags) is marked "Coming soon", as the header's
    // Accounts link is; the phone bar never shows a closed area.
    const comingSoon = "feature" in row && !isFeatureOn(features, row.feature);
    const inHeader = IN_HEADER_FROM_NAV_INLINE.has(row.key);
    const inPhoneBar = barRoutes.has(row.route);
    if (inHeader && inPhoneBar) {
      return [];
    }
    const hide: DrawerHide | undefined = inHeader
      ? "navInline"
      : inPhoneBar
        ? "navCollapsed"
        : undefined;
    return [{ ...row, hide, comingSoon }];
  });
}

/** App content for the shared `NavDrawer` (modal behaviour lives in `@repo/ui`). */
const MobileNavDrawer: FC<MobileNavDrawerProps> = ({ isOpen, onClose, user }) => {
  const { t } = useTranslation();
  const { profile } = useUserProfile();
  const { pathname, search } = useLocation();
  const currentRow = currentFooterRow(pathname, search);
  const rowProps = (row: NonNullable<typeof currentRow>, hide?: DrawerHide) => ({
    "aria-current": currentRow === row ? ("page" as const) : undefined,
    className: footerGridLink({ active: currentRow === row, hide }),
  });

  const features = useRolloutFeatures();
  const enabled = profile.enabledPages || [];
  const barRoutes = barRoutesOf(bottomBarTabs(profile, features));
  // Signed in, the bar shows the person's phone tabs. Signed out the drawer lists Home only, so
  // no `showWhen` item (Work log and invoicing) ever shows there.
  const signedInDrawer = user
    ? drawerLayout(
        filterNavRoutes(AUTH_NAV_ROUTES, enabled, isPageEnabled, {
          selfEmployed: profile.employmentType === "self-employed",
          features,
        }),
        barRoutes,
      )
    : undefined;

  return (
    <NavDrawer
      isOpen={isOpen}
      logo={<HomeLogo decorative renderLink={renderHomeLogoLink} />}
      onClose={onClose}
      footer={
        <>
          {!!user && (
            <div
              className={footerGrid()}
              data-testid="mobile-drawer-footer-grid"
              id="mobile-drawer-footer-grid"
            >
              {drawerFooterRows(barRoutes, features).map((row) => (
                <Link
                  key={row.key}
                  {...rowProps(row.key, row.hide)}
                  to={row.route}
                  onClick={onClose}
                >
                  <IconTile icon={row.icon} size={24} tone="teal" />
                  <span className={footerGridLabel()}>
                    {navLabel(t, "label" in row ? row.label : row.key)}
                  </span>
                  {row.comingSoon && <ComingSoonTag />}
                </Link>
              ))}
            </div>
          )}
          {/* The theme switch lives in the top bar at every width, so the drawer leaves it out. */}
          {user ? (
            <Form action="/logout" className={signOutForm()} method="post">
              <button className={signOutButton()} type="submit">
                <IconTile icon={LogOut} size={24} tone="neutral" />
                <span>{t("logOut", "Sign out")}</span>
              </button>
            </Form>
          ) : (
            <div className={footerRow()}>
              <UserLogin />
            </div>
          )}
        </>
      }
    >
      <NavMenu
        isMobile
        routes={
          // The bottom bar shows only when signed in; signed out the drawer is the only nav.
          signedInDrawer ? signedInDrawer.routes : [HOME_NAV_ROUTE]
        }
        // Signed in, the drawer leaves out what the phone bar or the tablet top bar shows, at that
        // width.
        hideAt={signedInDrawer?.hideAt}
        variant="mobile"
        onNavigate={onClose}
      />
    </NavDrawer>
  );
};

export default MobileNavDrawer;
