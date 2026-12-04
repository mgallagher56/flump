import { LogOut } from "@flump/icons/web";
import { HomeLogo, IconTile, NavDrawer } from "@repo/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Form, Link, useLocation } from "react-router";
import { navLabel } from "~/components/navigation/buildNavManifest";
import {
  AUTH_NAV_ROUTES,
  BOTTOM_BAR_TABS,
  DRAWER_FOOTER_ROUTES,
  filterNavRoutes,
  HOME_NAV_ROUTE,
} from "~/components/navigation/navConfig";
import type { NavRouteItem } from "~/components/navigation/navConfig";
import NavMenu from "~/components/navigation/NavMenu";
import { renderHomeLogoLink } from "~/components/navigation/renderHomeLogoLink";
import UserLogin from "~/components/navigation/UserLogin";
import { useInviteOnly } from "~/hooks/useInviteOnly";
import { useUserProfile } from "~/hooks/useUserProfile";
import { isPageEnabled } from "~/utils/pageConfig";
import {
  footerGrid,
  footerGridLabel,
  footerGridLink,
  footerRow,
  signOutButton,
  signOutForm,
  signUpLink,
} from "./MobileNavDrawer.styles";

interface MobileNavDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  user?: unknown;
  /** Signed-out sandbox: list the same tabs, with everything but Home disabled ("Sign up to open"). */
  sandbox?: boolean;
}

// Every destination in the signed-in nav needs an account, so the sandbox disables exactly these.
const SANDBOX_DISABLED_KEYS = new Set(
  AUTH_NAV_ROUTES.flatMap((route) => (route.children ? route.children : [route]).map((r) => r.key)),
);

type FooterRowKey = (typeof DRAWER_FOOTER_ROUTES)[number]["key"];

/**
 * Which footer row is the current page. Settings and Connect AI share `/app/profile`, so the tab
 * decides between them; a plain NavLink would mark both.
 */
export function currentFooterRow(pathname: string, search: string): FooterRowKey | undefined {
  if (pathname === "/tools" || pathname.startsWith("/tools/")) {
    return "tools";
  }
  if (pathname !== "/app/profile" && !pathname.startsWith("/app/profile/")) {
    return undefined;
  }
  return new URLSearchParams(search).get("tab") === "ai_connections" ? "connectAi" : "settings";
}

// Pages the phone bottom bar already lists (Home, Accounts, Budget, Pay) and the page "Pay" opens.
const BAR_KEYS = new Set([...BOTTOM_BAR_TABS.map((tab) => tab.key), "takeHome"]);

/**
 * With the bottom bar on screen the drawer holds only what the bar does not (owner ruling): no
 * second list of Home, Accounts, Budget and Pay. A group keeps its pages the bar cannot reach (Self
 * Assessment under Pay).
 */
export function withoutBarPages(routes: Array<NavRouteItem>): Array<NavRouteItem> {
  return routes.flatMap((route) => {
    if (!route.children) {
      return BAR_KEYS.has(route.key) ? [] : [route];
    }
    const children = route.children.filter((child) => !BAR_KEYS.has(child.key));
    if (children.length === 0) {
      return [];
    }
    return [{ ...route, children }];
  });
}

/** App content for the shared `NavDrawer` (modal behaviour lives in `@repo/ui`). */
const MobileNavDrawer: FC<MobileNavDrawerProps> = ({ isOpen, onClose, user, sandbox }) => {
  const { t } = useTranslation();
  const inviteOnly = useInviteOnly();
  const { profile } = useUserProfile();
  const { pathname, search } = useLocation();
  const currentRow = currentFooterRow(pathname, search);
  const rowProps = (row: NonNullable<typeof currentRow>) => ({
    "aria-current": currentRow === row ? ("page" as const) : undefined,
    className: footerGridLink({ active: currentRow === row }),
  });

  const enabled = profile.enabledPages || [];
  const authRoutes = user
    ? filterNavRoutes(AUTH_NAV_ROUTES, enabled, isPageEnabled)
    : sandbox
      ? AUTH_NAV_ROUTES
      : [];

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
              {DRAWER_FOOTER_ROUTES.map((row) => (
                <Link key={row.key} {...rowProps(row.key)} to={row.route} onClick={onClose}>
                  <IconTile icon={row.icon} size={24} tone="teal" />
                  <span className={footerGridLabel()}>
                    {navLabel(t, "label" in row ? row.label : row.key)}
                  </span>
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
      {sandbox && !user && !inviteOnly ? (
        <Link className={signUpLink()} to="/signup" onClick={onClose}>
          {t("signUp", "Sign up")}
          <span>{t("signUpToOpen", "Sign up to open")}</span>
        </Link>
      ) : null}
      <NavMenu
        isMobile
        routes={
          // The bottom bar shows signed in and in the sandbox; elsewhere the drawer is the only nav.
          user || sandbox ? withoutBarPages(authRoutes) : [HOME_NAV_ROUTE, ...authRoutes]
        }
        // Signed in, "Pay" with its pages is inline in the tablet top bar, so the drawer drops it
        // there. The signed-out bar shows only Home, so the sandbox drawer keeps every group.
        isGroupInlineFromNavInline={user ? (item) => BAR_KEYS.has(item.key) : undefined}
        isRouteDisabled={
          sandbox && !user ? (item) => SANDBOX_DISABLED_KEYS.has(item.key) : undefined
        }
        variant="mobile"
        onNavigate={onClose}
      />
    </NavDrawer>
  );
};

export default MobileNavDrawer;
