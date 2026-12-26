import { isSessionInCookies } from "@flump/finance-engine/session-presence";
import {
  Button,
  HomeLogo,
  NavDrawer,
  navDrawerBody,
  navDrawerLink,
  ThemeToggle,
  TopBar,
  topBarOptionalAction,
  VisuallyHidden,
  useHydrated,
  useWhenChanged,
} from "@repo/ui";
import type { AppNavChild, AppNavItem, AppNavRenderLink, HomeLogoLinkProps } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { ExternalLink } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import type { FC } from "react";
import { Link, useLocation } from "react-router";
import { useThemeContext } from "../../context/ThemeContext";
import { FEATURE_LINKS, FEATURES_INDEX_LINK, MOBILE_APP_LINK } from "../../utils/featureLinks";
import { HELP_LINK, isHelpPath } from "../../utils/helpLink";
import { isHelpOpen } from "../../utils/openAreas";
import { openPages } from "../../utils/switchedPages";
import { getAppUrl } from "../../utils/url";
import { MotionToggle } from "../MotionToggle/MotionToggle";
import { StoreBadges } from "../StoreBadges/StoreBadges";
import {
  belowWide,
  drawerCta,
  drawerStores,
  drawerDivided,
  drawerGroup,
  drawerGroupHeading,
  drawerLinkCurrent,
  drawerLinkHint,
  drawerLinkLabel,
  drawerLinkRow,
  drawerSignIn,
  fullLabel,
  headerAuth,
  headerButton,
  logoName,
  shortLabel,
  wideOnly,
  headerColumn,
} from "./Header.styles";

interface MarketingNavItem extends AppNavItem {
  /** Helper text shown beside the label in the mobile drawer. */
  hint: string;
  /** Opens the web app in a new tab rather than a marketing route. */
  external?: boolean;
}

const DRAWER_ID = "mobile-nav-drawer";
const FEATURES_INDEX_KEY = "features-index";

/**
 * The Features menu (E42 S4; order from the approved features prototype, 27 Nov 2026): the five
 * areas in the app's order, the AI connection, any open switched pages, then "All features"; a divider; then Security and
 * privacy, so it stays one press from every page.
 */
const featureLinks = (): Array<AppNavChild> => [
  ...FEATURE_LINKS.map((feature) => ({
    key: feature.key,
    label: feature.name,
    href: feature.path,
    description: feature.menuDescription,
  })),
  ...openPages().map((page) => ({
    key: page.path,
    label: page.name,
    href: page.path,
    description: page.menuDescription,
  })),
  {
    key: FEATURES_INDEX_KEY,
    label: FEATURES_INDEX_LINK.menuLabel,
    href: FEATURES_INDEX_LINK.path,
    description: FEATURES_INDEX_LINK.menuDescription,
  },
  // The mobile app after the list of features (feature review, owner, 9 Dec 2026).
  {
    key: "mobile-app",
    label: MOBILE_APP_LINK.navLabel,
    href: MOBILE_APP_LINK.path,
    description: MOBILE_APP_LINK.menuDescription,
  },
  {
    key: "security",
    label: "Security and privacy",
    href: "/security",
    description: "What Flump can see",
    dividerBefore: true,
  },
];

/** `id` of every page's `<main>`, target of the skip link. */
export const MAIN_ID = "main";

/**
 * The home link with the name "Flump" beside the logo. The link keeps its accessible name, so the
 * visible name is hidden from assistive technology and not read twice.
 */
const renderHomeLogoLink = ({ children, ...props }: HomeLogoLinkProps) => (
  <Link to="/" {...props}>
    {children}
    <span aria-hidden="true" className={logoName()} data-testid="home-logo-name">
      Flump
    </span>
  </Link>
);

/** Feature paths and the menu key each one marks (the Features group then shows as current). */
const MENU_KEYS: Readonly<Record<string, string>> = {
  [FEATURES_INDEX_LINK.path]: FEATURES_INDEX_KEY,
  ...Object.fromEntries(FEATURE_LINKS.map((feature) => [feature.path, feature.key])),
  "/security": "security",
  [MOBILE_APP_LINK.path]: "mobile-app",
  "/pricing": "pricing",
  "/contact": "contact",
};

const activeKeyFor = (pathname: string): string | undefined => {
  const lower = pathname.toLowerCase();
  const path = lower.length > 1 ? lower.replace(/\/+$/, "") : lower;
  if (isHelpPath(path)) {
    return "help";
  }
  return Object.hasOwn(MENU_KEYS, path)
    ? MENU_KEYS[path]
    : openPages().find((page) => page.path === path)?.path;
};

/**
 * Marketing site header. Same chrome as the web app (`TopBar`, `HomeLogo`, `ThemeToggle` and
 * `NavDrawer` from `@repo/ui`, switching at the shared nav breakpoint); only the links and calls
 * to action are the site's own.
 */
export const Header: FC = () => {
  const hydrated = useHydrated();
  const hasSession = useMemo(() => hydrated && isSessionInCookies(document.cookie), [hydrated]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const { preference, setPreference } = useThemeContext();
  const appUrl = getAppUrl();

  // Two links (E42 S4; the preview dropped, owner, 20 Dec 2026): Features (a menu) and Pricing. Calculators and the AI connection
  // no longer have top links; the AI connection is in the Features menu like every other feature.
  const links = useMemo(() => featureLinks(), []);
  const items = useMemo<Array<AppNavItem>>(
    () => [
      {
        key: "features",
        label: FEATURES_INDEX_LINK.navLabel,
        href: FEATURES_INDEX_LINK.path,
        children: links,
      },
      { key: "pricing", label: "Pricing", href: "/pricing" },
      ...(isHelpOpen() ? [{ key: "help", label: HELP_LINK.name, href: HELP_LINK.path }] : []),
    ],
    [links],
  );

  // The phone menu: the Features group under its heading, then the other pages with a hint each.
  // Contact is here and in the footer; the top bar has no room for it.
  const drawerItems = useMemo<Array<MarketingNavItem>>(
    () => [
      { key: "pricing", label: "Pricing", href: "/pricing", hint: "Free to use" },
      ...(isHelpOpen()
        ? [{ key: "help", label: HELP_LINK.name, href: HELP_LINK.path, hint: "How to do things" }]
        : []),
      { key: "contact", label: "Contact", href: "/contact", hint: "Email us" },
    ],
    [],
  );

  // Close the drawer on every route change.
  useWhenChanged(location.pathname, () => setMobileMenuOpen(false));

  const closeMenu = useCallback(() => setMobileMenuOpen(false), []);

  const currentFor = (href: string) =>
    href === HELP_LINK.path && location.pathname !== href ? "true" : "page";

  const renderLink: AppNavRenderLink = (item, className, children, ariaCurrent) =>
    (item as MarketingNavItem).external ? (
      <a className={className} href={item.href} rel="noreferrer" target="_blank">
        {children}
        <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
      </a>
    ) : (
      <Link
        aria-current={ariaCurrent && currentFor(item.href)}
        className={className}
        to={item.href}
      >
        {children}
      </Link>
    );

  const activeKey = activeKeyFor(location.pathname);

  return (
    <>
      <VisuallyHidden as="a" focusable href={`#${MAIN_ID}`}>
        Skip to main content
      </VisuallyHidden>
      <TopBar
        actions={
          <>
            {/* "Reduce motion" (MK14), beside the theme switch: "In the navbar if it fits, and in
                the menu otherwise" (owner, 28 Nov 2026). It fits down to 320px, so it is always
                in the bar. */}
            <MotionToggle />
            {/* One 44px button below 1024px (as in the web app); the three-way switch from there. */}
            <ThemeToggle
              className={belowWide()}
              id="theme-toggle-compact"
              onChange={setPreference}
              preference={preference}
              variant="cycle"
            />
            <div className={wideOnly()}>
              <ThemeToggle onChange={setPreference} preference={preference} />
            </div>
            <div className={cx(headerAuth(), topBarOptionalAction())}>
              {hasSession ? (
                <Button asChild className={headerButton()} size="sm" variant="primary">
                  <a href={`${appUrl}/`}>
                    <span className={fullLabel()}>Go to dashboard</span>
                    <span className={shortLabel()}>Dashboard</span>
                  </a>
                </Button>
              ) : (
                // The header's only action signed out: no call to action (owner, 28 Nov 2026).
                // From 1024px only: at 768px the bar has no room for it. Below that "Sign in" is at
                // the top of the menu and in the footer. The wrapper owns the display swap, so it never
                // competes with the button's own display.
                <span className={wideOnly()}>
                  <Button asChild className={headerButton()} size="sm" variant="ghost">
                    <a href={`${appUrl}/login`}>
                      <span className={fullLabel()}>Sign in</span>
                      <span className={shortLabel()}>Sign in</span>
                    </a>
                  </Button>
                </span>
              )}
            </div>
          </>
        }
        activeKey={activeKey}
        className={headerColumn()}
        items={items}
        logo={<HomeLogo current={location.pathname === "/"} renderLink={renderHomeLogoLink} />}
        menuControls={DRAWER_ID}
        menuExpanded={mobileMenuOpen}
        linksFrom="wide"
        menuBelow="wide"
        menuLabel="Open navigation menu"
        navLabel="Primary"
        renderLink={renderLink}
        onMenuClick={() => setMobileMenuOpen((open) => !open)}
      />
      <NavDrawer
        footer={
          <div className={drawerStores()}>
            {/* The app's stores at the bottom of the phone menu (owner feedback, 20 Dec 2026). */}
            <StoreBadges data-testid="drawer-store-badges" size="compact" />
          </div>
        }
        id={DRAWER_ID}
        isOpen={mobileMenuOpen}
        logo={<HomeLogo renderLink={renderHomeLogoLink} />}
        onClose={closeMenu}
      >
        <nav aria-label="Mobile navigation" className={navDrawerBody()}>
          <div className={drawerSignIn()}>
            {hasSession ? (
              <Button asChild className={drawerCta()} size="md" variant="primary">
                <a href={`${appUrl}/`} onClick={closeMenu}>
                  Go to dashboard
                </a>
              </Button>
            ) : (
              // No call to action in the header or its menu (owner, 28 Nov 2026): Sign in only.
              <Button asChild className={drawerCta()} size="md" variant="outline">
                <a href={`${appUrl}/login`} onClick={closeMenu}>
                  Sign in
                </a>
              </Button>
            )}
          </div>
          <p className={drawerGroupHeading()} id="drawer-features-heading">
            {FEATURES_INDEX_LINK.navLabel}
          </p>
          <ul aria-labelledby="drawer-features-heading" className={drawerGroup()}>
            {links.map((link) => (
              <li className={link.dividerBefore ? drawerDivided() : undefined} key={link.key}>
                <Link
                  aria-current={link.key === activeKey ? "page" : undefined}
                  className={cx(
                    navDrawerLink(),
                    link.key === activeKey ? drawerLinkCurrent() : undefined,
                  )}
                  to={link.href}
                  onClick={closeMenu}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
          {drawerItems.map((item) => {
            const className = cx(navDrawerLink(), drawerLinkRow());
            const content = (
              <>
                <span className={drawerLinkLabel()}>
                  {item.label}
                  {item.external && (
                    <>
                      <ExternalLink aria-hidden="true" size={14} />
                      <VisuallyHidden>(opens in a new tab)</VisuallyHidden>
                    </>
                  )}
                </span>
                <span className={drawerLinkHint()}>{item.hint}</span>
              </>
            );
            return item.external ? (
              <a
                className={className}
                href={item.href}
                key={item.key}
                rel="noreferrer"
                target="_blank"
                onClick={closeMenu}
              >
                {content}
              </a>
            ) : (
              <Link
                aria-current={item.key === activeKey ? currentFor(item.href) : undefined}
                className={className}
                key={item.key}
                to={item.href}
                onClick={closeMenu}
              >
                {content}
              </Link>
            );
          })}
        </nav>
      </NavDrawer>
    </>
  );
};
