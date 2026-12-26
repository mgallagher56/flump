import { displayCurrency, setDisplayCurrency } from "@flump/format";
import {
  DialogStandInContext,
  MOTION_INIT_SCRIPT,
  OrbAreaProvider,
  PageActionsProvider,
  THEME_INIT_SCRIPT,
  ToastProvider,
  useThemePreference,
  VisuallyHidden,
  usePageArrival,
  useHydrated,
} from "@repo/ui";
import { css, cx } from "@repo/ui/styled-system/css";
import { Fragment, lazy, Suspense, useEffect, useMemo, useRef } from "react";
import type { FC, ReactNode } from "react";
import type { LoaderFunctionArgs } from "react-router";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  redirect,
  Scripts,
  useLoaderData,
  useLocation,
  useMatches,
  useRevalidator,
  useRouteError,
} from "react-router";
import { AppBottomBar } from "./components/navigation/AppBottomBar/AppBottomBar";
import { AreaPages } from "./components/navigation/AreaPages/AreaPages";
import { NavigationProgress } from "./components/navigation/NavigationProgress/NavigationProgress";
import { SIDE_MENU_INIT_SCRIPT } from "./components/navigation/SideMenu/sideMenuRail";
import { SideMenuSlot } from "./components/navigation/SideMenu/SideMenuSlot";
import {
  besideSideMenu,
  besideSideMenuPage,
} from "./components/navigation/SideMenu/SideMenuSlot.styles";
import { AppFooter } from "./components/structure/footer/AppFooter/AppFooter";
import Header from "./components/structure/header/Header";
import { ResponsiveProvider } from "./context/ResponsiveContext";
import { shownAppColour } from "./features/app-colours/appColour";
import { appColoursHref } from "./features/app-colours/appColours.server";
import { AppColourSheet } from "./features/app-colours/components/AppColourSheet/AppColourSheet";
import { exampleGateMiddleware } from "./features/example/exampleGate.server";
import { exampleShown } from "./features/example/exampleSession.server";
import {
  ExampleStandIn,
  LazyExampleLayer,
  useExamplePartsEarly,
} from "./features/example/lazyExample";
import { RouteErrorBoundary } from "./features/feedback/components/RouteErrorBoundary/RouteErrorBoundary";
import { useIsFocusedShell, useIsPlainShell } from "./features/onboarding/focusedShell";
import type { SignOutWatchProps } from "./features/settings/components/SignOutWatch/SignOutWatch";
import { useCountPageViews } from "./hooks/useCountPageViews";
import { ExampleContext, useExample } from "./hooks/useExample";
import { useLoadedCode } from "./hooks/useLoadedCode";
import { RolloutFeaturesContext, useRolloutFeatures } from "./hooks/useRolloutFeatures";
import { RefusedRootDataContext, refusedRootDataFrom, useRootData } from "./hooks/useRootData";
import { forgetRootUserOnAuthError, useRootUser } from "./hooks/useRootUser";
import { useRouteFocus } from "./hooks/useRouteFocus";
import { useScrollPlaces } from "./hooks/useScrollPlaces";
import { useScrollRestoreAfterGrowth } from "./hooks/useScrollRestoreAfterGrowth";
import { BusinessSpaceContext, hasBusinessSpace } from "./hooks/useSpaces";
import { CountryContext } from "./hooks/useUkRules";
import { useSavedProfile } from "./hooks/useUserProfile";
import type { UserProfile } from "./hooks/useUserProfile";
import { WaitingImportsContext } from "./hooks/useWaitingImports";
import i18n from "./i18n";
import { registerSavedDataReload, revalidateRootData } from "./services/conflict";
import { areaFor, hasOrbs } from "./utils/areaFor";
import "@repo/ui/fonts.css";
// The grain tiles' variables (app redesign G1). Only the web app loads them: the marketing site
// never requests a tile.
import "@repo/ui/grain.css";
import "@repo/ui/orbs.css";
import "@repo/ui/app-look.css";
import { TermsStatusResponse } from "@flump/api-contract";
import { hasUpcomingAcceptanceChange } from "@flump/business-details/legal-pages";
import { isUpcoming } from "~/features/legal/terms";
import { backendFetch } from "~/services/backend-client.server";
import { getMarketingUrl } from "~/utils/marketingUrl";
import styles from "./index.css?url";

import { sentryPublicEnv } from "./observability/env";
import { securityMiddleware } from "./security/middleware.server";
import { useNonce } from "./security/nonce";
import { areaGate } from "./services/area-gate.server";
import { ACCOUNT_ERASED_PATH, BackendError, isAccountErased } from "./services/backend-error";
import { displayCurrencyMiddleware } from "./services/display-currency.server";
import { loadFrameBusinessName } from "./services/root-business.server";
import { loadRootFeatures } from "./services/root-features.server";
import { loadWaitingImports } from "./services/root-imports.server";
import { loadRootProfile } from "./services/root-profile.server";
import {
  isTermsExemptPath,
  isTermsNotAccepted,
  termsAcceptanceRedirect,
  termsGateMiddleware,
} from "./services/terms-gate.server";
import { appUmamiScript } from "./services/umami.server";
import { ThemeContext } from "./ThemeContext";
import { getAuthSession } from "./utils/auth.server";
import { isMobileRequest } from "./utils/isMobileRequest";
import type { RolloutFeatures } from "./utils/rollout";
import { SHARE_IMAGE, shareMetaTags } from "./utils/shareMeta";
import { watchLogoutForms, watchViewAccessDraft } from "./utils/userStorage";

/**
 * The web app's look (app redesign W1): `data-look="app"` on <html> turns on the shared components'
 * redesign materials (the rules in `@repo/ui/app-look.css`). The marketing site
 * never sets it, so it keeps its approved look.
 */
const APP_LOOK = "app";

// Same favicon file as the marketing site (guarded by chrome-parity.laws.test.ts).
export const links = () => [
  { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
  { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
  { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
  { rel: "manifest", href: "/site.webmanifest" },
  { rel: "stylesheet", href: styles },
];

// The terms gate runs inside the security middleware, so its answers get the same headers.
// The display currency comes first, so everything after it runs inside the request's own.
// The area gate runs last: a page of an area not open yet (rollout flags) is a missing page.
export const middleware = [
  displayCurrencyMiddleware,
  securityMiddleware,
  exampleGateMiddleware,
  termsGateMiddleware,
  areaGate(async (accessToken, person) => ({
    businessName: await loadFrameBusinessName(accessToken, person),
    appColoursHref: appColoursHref(person.features),
  })),
];

// A save refused with 412 reloads the profile too, so the next save sends its latest version.
export const shouldRevalidate = revalidateRootData;

export const loader = async (args: LoaderFunctionArgs) => {
  const locale = i18n.lng;
  const session = await getAuthSession(args, { ensureSignedIn: false });
  // A user without an access token is treated as signed out; never invent a token.
  const user = session.accessToken ? session.user : null;
  // Server-only: used below to fetch the profile and never returned from this loader (E20-N8).
  const { accessToken } = session;
  let userProfile: UserProfile | null = null;
  // The profile read starts first (the terms gate may already have it), then the rollout flags
  // beside it (reused for 30 s per session, so most page changes spend no backend call on them).
  // The flags never fail the page: null shows what the person chose.
  let profileRead: Promise<UserProfile> | null = null;
  let featuresRead = Promise.resolve<RolloutFeatures>(null);
  if (user && accessToken) {
    profileRead = loadRootProfile(args.context, accessToken, args.request.signal);
    featuresRead = loadRootFeatures(accessToken, args.request.signal);
  }

  if (user && accessToken) {
    try {
      // Shared with the terms gate, which may already have read it for this request.
      userProfile = await (profileRead ??
        loadRootProfile(args.context, accessToken, args.request.signal));
    } catch (error) {
      // An erased account (410) goes to the page that finishes the deletion, unless already there.
      if (isAccountErased(error) && !args.url.pathname.startsWith("/account-deleted")) {
        throw redirect(ACCOUNT_ERASED_PATH);
      }
      // Not yet agreed to the terms in force: the acceptance page, unless already on a page that
      // works without agreeing (the acceptance page itself, sign-out, the export download). The
      // terms gate catches full page loads first; this catches client navigations.
      if (isTermsNotAccepted(error)) {
        if (!isTermsExemptPath(args.url.pathname)) {
          throw termsAcceptanceRedirect(args.url);
        }
      }
      // Keep the shell up without a profile; log only the kind and endpoint, never the token.
      if (error instanceof BackendError) {
        console.error("Root loader profile failed", { kind: error.kind, endpoint: error.endpoint });
      } else {
        throw error;
      }
    }
  }

  // A coming change to the terms or privacy notice (published, not yet in force), shown on the
  // home page only. Asked of the backend only there and only while LEGAL_PAGES holds a version
  // dated in the future, so no other page load spends a read on it (every read counts against the
  // person's rate limit). Best effort: a failed read shows no notice.
  let termsUpcoming: { terms: boolean; privacyNotice: boolean; effectiveFrom: string } | null =
    null;
  const onHome = args.url.pathname === "/";
  if (onHome && userProfile && accessToken && hasUpcomingAcceptanceChange(new Date())) {
    const status = await backendFetch("/user-profile/terms-acceptance", {
      accessToken,
      schema: TermsStatusResponse,
      signal: args.request.signal,
    }).catch((): null => null);
    if (status && isUpcoming(status)) {
      const [effectiveFrom] = [status.terms.effectiveFrom, status.privacyNotice.effectiveFrom]
        .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
        .reverse();
      termsUpcoming = {
        terms: status.terms.changed,
        privacyNotice: status.privacyNotice.changed,
        effectiveFrom: effectiveFrom ?? status.terms.effectiveFrom,
      };
    }
  }

  const features = userProfile === null ? null : await featuresRead;
  // Only people Imports is open to: nobody else can have one waiting.
  const waitingImports =
    accessToken && features?.includes("imports")
      ? await loadWaitingImports(accessToken, args.url.pathname, args.request.signal)
      : 0;

  const businessName = await loadFrameBusinessName(accessToken, {
    profile: userProfile,
    features,
    pathname: args.url.pathname,
    signal: args.request.signal,
  });

  return {
    isMobileClient: isMobileRequest(args.request),
    locale,
    // The image link previews show. Previews need an absolute URL.
    shareImage: `${new URL(args.request.url).origin}${SHARE_IMAGE.path}`,
    // Origin of the marketing site, the home of the legal pages the footers link to. Public.
    marketingUrl: getMarketingUrl(args.request.url),
    user,
    userProfile,
    // The areas on for this person (rollout flags), or null when not known.
    features,
    waitingImports,
    businessName,
    appColoursHref: appColoursHref(features),
    termsUpcoming,
    // The example somebody with no account is looking around with, or null.
    example: await exampleShown(accessToken),
    webSignIn: session.webSignIn,
    // The browser's only public config channel (E20-N8): the three non-secret Sentry keys that
    // entry.client.tsx reads from `window.ENV`. Never add a token, API URL or other secret here.
    ENV: sentryPublicEnv(process.env),
    // Counting visits (services/umami.server.ts): the tracker tag's attributes, or null when off.
    umamiScript: appUmamiScript(args.request.url),
  };
};

/** Until hydration, header and nav buttons show a progress cursor: a click there cannot act yet. */
const preHydrationChrome = css({
  "&:not([data-hydrated]) :is(header, nav) button": { cursor: "progress" },
});

/** Every page is British English, whatever the i18next language code says. */
const DOCUMENT_LANG = "en-GB";

/**
 * The route outlet. While a navigation loads, the current page stays on screen untouched and the
 * only loading signal is the thin `NavigationProgress` bar (after the shared delay); the new page
 * replaces it in one step when its data is ready. No generic page skeleton: one that does not match
 * the destination moves the layout twice (UX-GUIDELINES "Loading").
 */
/**
 * The phone quick actions button and its menu, loaded after first paint so the menu primitive
 * stays out of every page's first-load script (UX-GUIDELINES AT9). Drawn once the page has
 * hydrated: before that a press could not open it.
 */
const QuickActionsButton = lazy(async () => ({
  default: (await import("./components/navigation/QuickActionsButton/QuickActionsButton"))
    .QuickActionsButton,
}));

/** Only while new terms are published and not yet in force, so its code loads only then. */
const TermsChangeNotice = lazy(async () => ({
  default: (await import("~/features/legal/components/TermsChangeNotice/TermsChangeNotice"))
    .TermsChangeNotice,
}));

async function loadSignOutWatch(): Promise<FC<SignOutWatchProps>> {
  try {
    const code = await import("./features/settings/components/SignOutWatch/SignOutWatch");
    return code.SignOutWatch;
  } catch {
    await new Promise((again) => {
      setTimeout(again, 5000);
    });
    return loadSignOutWatch();
  }
}
const SIGN_OUT_WATCH = { loaded: () => undefined, load: loadSignOutWatch };

function SignOutWatchSlot(props: SignOutWatchProps) {
  const { value: Watch } = useLoadedCode<FC<SignOutWatchProps>>(SIGN_OUT_WATCH);
  return Watch ? <Watch {...props} /> : null;
}

function RouteOutlet() {
  return <Outlet />;
}

interface PersonContextsProps {
  user: unknown;
  profile: UserProfile;
  children: ReactNode;
}

/** What the chrome and every page read about the person: their country, and their business. */
function PersonContexts({ user, profile, children }: PersonContextsProps) {
  const features = useRolloutFeatures();
  const businessName = useRootData()?.businessName;
  // Only for someone with Business on who has set one up (owner, 24 December 2026). A name that
  // could not be read keeps the switch: one failed read must not take the business's menu away.
  const canSwitch = Boolean(user) && hasBusinessSpace(profile, features) && businessName !== null;
  const space = useMemo(
    () => ({ canSwitch, businessName: businessName ?? null }),
    [canSwitch, businessName],
  );
  return (
    <CountryContext.Provider value={profile.country}>
      <BusinessSpaceContext.Provider value={space}>{children}</BusinessSpaceContext.Provider>
    </CountryContext.Provider>
  );
}

interface AppShellProps {
  user: unknown;
  /** A focused flow (onboarding) draws its own header, so the shell leaves out the app nav. */
  focused?: boolean;
  /** A focused page with nothing drawn behind it. */
  plain?: boolean;
  children: ReactNode;
}

/**
 * The app chrome shared by every page and by the root error boundary, so error and 404 pages keep
 * the normal header (signed in or out) and, on a phone, the bottom bar.
 */
function AppShell({ user, focused = false, plain = false, children }: AppShellProps) {
  // Signed in and not in a focused flow: the phone bar, the tablet side menu and the footer show.
  const hasAppNav = Boolean(user) && !focused;
  const hydrated = useHydrated();
  const example = useExample();
  // The phone bar's three middle tabs come from the saved profile (Settings, General).
  const profile = useSavedProfile();
  // The hydration signal, set here so pages and the error boundary both raise it: chrome controls
  // read it to stop looking pressable before script runs, and end-to-end tests wait on
  // `html[data-hydrated]` instead of a timeout.
  useEffect(() => {
    document.documentElement.dataset.hydrated = "true";
  }, []);
  // Sign-out wipes this browser's per-user storage (E19 A6); covers every form posting to /logout,
  // here so that it also covers the error pages, which have the same account menu.
  useEffect(() => watchLogoutForms(), []);
  useEffect(() => watchViewAccessDraft(), []);
  // A new page starts with focus on <main>; useScrollPlaces puts it at the top.
  useRouteFocus();
  const mainRef = useRef<HTMLElement>(null);
  const routeId = useMatches().at(-1)?.id;
  usePageArrival(mainRef, routeId);
  useExamplePartsEarly(routeId);
  // Back and Forward keep the saved place while a page that sizes itself late (charts) grows.
  useScrollRestoreAfterGrowth();
  // The page's area: its header orbs' images (A4), and `data-area` for area styling.
  const area = areaFor(useLocation().pathname);
  return (
    <PersonContexts profile={profile} user={user}>
      <VisuallyHidden as="a" focusable href="#main-content">
        Skip to content
      </VisuallyHidden>
      <NavigationProgress />
      {/* Layout offsets other components read: the mobile bottom bar height (the toast viewport
          adds the safe-area inset itself) and the sticky header height (SimulatorSplitLayout's
          sticky parts sit below it). */}
      <div
        // An example's bar and switch write the room they need here (`useShellRoom`).
        data-app-shell=""
        data-area={area}
        className={cx(
          focused &&
            !plain &&
            css({
              // A focused flow's wash is painted here, edge to edge: the page sits inside the
              // padded <main> below, so a wash on the page itself stopped short of the top and left.
              backgroundImage:
                "radial-gradient(1200px 520px at 20% -120px, token(colors.surface.wash.soft), transparent 70%)",
              backgroundRepeat: "no-repeat",
            }),
          css({
            // A column at least the window tall: <main> takes what the header and footer leave,
            // so the footer ends at the foot of the screen however short the page is.
            display: "flex",
            flexDirection: "column",
            minHeight: "100dvh",
            // The TopBar's height at every width: its 50px logo, 8px above and below, 1px border.
            // With an example's bar (48px) over it, until that is measured or with no script.
            "--app-header-offset": example ? "115px" : "67px",
            "--app-bottom-bar-offset": {
              base: hasAppNav ? "72px" : "0px",
              _navInline: "0px",
            },
            // The phone quick actions button above the bar: 56px and its 12px gap (spacing token
            // 3), which the footer also reserves so the button never covers the page's end. Drawn
            // below md only, where the section spots are not.
            "--app-quick-actions-offset": {
              base: hasAppNav ? "68px" : "0px",
              md: "0px",
            },
          }),
        )}
      >
        <DialogStandInContext.Provider value={example ? ExampleStandIn : null}>
          <PageActionsProvider>
            <ToastProvider>
              <OrbAreaProvider value={hasOrbs(area) ? area : undefined}>
                {!focused && <Header />}
                <div className={besideSideMenu()}>
                  {hasAppNav && <SideMenuSlot />}

                  <div className={besideSideMenuPage()}>
                    {!focused && <AreaPages />}
                    <div
                      className={css({
                        flex: "1",
                        display: "flex",
                        flexDirection: "column",
                        // Its full column: auto side margins would otherwise shrink a flex item to fit.
                        width: "100%",
                        maxWidth: "1536px",
                        // Home sets its own width, wider than this on a large screen.
                        "&:has(> main > [data-wide-page])": { maxWidth: "none" },
                        margin: "0 auto",
                        paddingX: { base: "12px", md: "24px" },
                      })}
                    >
                      <main
                        data-page-shell="web"
                        id="main-content"
                        ref={mainRef}
                        tabIndex={-1}
                        className={css({
                          flex: "1",
                          // One gap between the sticky header and every page's first block, so no
                          // page title or banner sits flush against the header.
                          paddingTop: { base: "4", md: "6" },
                          // One gap, the section gap, between every page's last block and the footer,
                          // whether or not the page uses PageBody (which adds none inside this main).
                          paddingBottom: "page.section",
                          // A signed-out tool or guide page carries its own footer inside <main>: the
                          // page fills <main>, with no gap under that footer.
                          "&:has(> [data-own-footer])": {
                            display: "flex",
                            flexDirection: "column",
                            paddingBottom: "0",
                          },
                        })}
                      >
                        <Fragment key={example?.id}>{children}</Fragment>
                      </main>
                      {!focused && <AppBottomBar profile={profile} user={user} />}
                      {!focused && hydrated && Boolean(user) ? (
                        <Suspense fallback={null}>
                          {example ? (
                            <LazyExampleLayer example={example} />
                          ) : (
                            <QuickActionsButton profile={profile} user={user} />
                          )}
                        </Suspense>
                      ) : null}
                    </div>
                  </div>
                </div>

                {hasAppNav && <AppFooter />}
              </OrbAreaProvider>
            </ToastProvider>
          </PageActionsProvider>
        </DialogStandInContext.Provider>
      </div>
    </PersonContexts>
  );
}

export default function App() {
  useScrollPlaces();
  const {
    user,
    ENV,
    isMobileClient,
    termsUpcoming,
    shareImage,
    features,
    waitingImports,
    umamiScript,
    userProfile,
    example,
    webSignIn,
  } = useLoaderData<typeof loader>();
  // Every amount below is written in this currency. Set while rendering, before any child renders,
  // and the shell is keyed on it, so a change of country draws every figure again. A signed-in
  // person whose profile could not be read this time keeps the currency already set.
  if (userProfile || !user) {
    setDisplayCurrency(userProfile?.currency);
  }
  const currency = displayCurrency();
  const colour = shownAppColour(userProfile);
  const location = useLocation();
  const nonce = useNonce();
  const { theme, preference, setPreference, toggleTheme } = useThemePreference();
  const focused = useIsFocusedShell();
  const plain = useIsPlainShell();

  // Counting visits: the first view and each move to another page (only when the tracker is on).
  useCountPageViews();

  // A browser-side save refused with 412 reloads every loader's saved data (BE-16).
  const revalidator = useRevalidator();
  useEffect(() => {
    registerSavedDataReload(() => void revalidator.revalidate());
    return () => registerSavedDataReload(null);
  }, [revalidator]);

  return (
    <html
      className={cx(theme === "dark" ? "dark" : undefined, preHydrationChrome)}
      data-colour={colour ?? undefined}
      data-look={APP_LOOK}
      data-theme={theme}
      lang={DOCUMENT_LANG}
    >
      <head>
        <meta charSet="utf-8" />
        <meta content="width=device-width,initial-scale=1,viewport-fit=cover" name="viewport" />
        <meta name="color-scheme" content="light dark" />
        <Meta />
        <Links />
        {colour ? <AppColourSheet colour={colour} /> : null}
        {shareMetaTags(shareImage).map((tag) => (
          <meta key={"property" in tag ? tag.property : tag.name} {...tag} />
        ))}
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: `window.ENV = ${JSON.stringify(ENV).replaceAll("<", String.raw`\u003c`)};`,
          }}
        />
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {/* The Pause motion choice, applied before paint so no orb starts moving (G6, R5). */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: MOTION_INIT_SCRIPT }} />
        {/* The tablet side menu left collapsed, so the page is drawn once at its width. */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: SIDE_MENU_INIT_SCRIPT }} />
        {/* Counting visits, only when configured: Flump's own Umami, deferred (privacy 0.11). */}
        {umamiScript ? <script defer nonce={nonce} {...Object.fromEntries(umamiScript)} /> : null}
      </head>
      <body
        className={css({
          backgroundColor: "surface.canvas",
          color: "text.primary",
          fontFamily: "body",
          margin: "0",
          minHeight: "100dvh",
          _motionSafe: {
            transition:
              "background-color token(durations.base) token(easings.standard), color token(durations.base) token(easings.standard)",
          },
        })}
      >
        <ThemeContext.Provider value={{ theme, preference, setPreference, toggleTheme }}>
          <RolloutFeaturesContext.Provider value={features ?? null}>
            <ResponsiveProvider serverIsMobile={isMobileClient}>
              <WaitingImportsContext.Provider value={waitingImports ?? 0}>
                <ExampleContext.Provider value={example}>
                  <AppShell key={currency} focused={focused} plain={plain} user={user}>
                    <RouteOutlet />
                    {/* Below the page, never above its h1 (UX-GUIDELINES E8). */}
                    {termsUpcoming && (!focused || plain) ? (
                      <Suspense fallback={null}>
                        <TermsChangeNotice
                          {...termsUpcoming}
                          next={`${location.pathname}${location.search}`}
                        />
                      </Suspense>
                    ) : null}
                  </AppShell>
                  {webSignIn ? <SignOutWatchSlot signIn={webSignIn} /> : null}
                </ExampleContext.Provider>
              </WaitingImportsContext.Provider>
            </ResponsiveProvider>
          </RolloutFeaturesContext.Provider>
        </ThemeContext.Provider>
        <Scripts nonce={nonce} />
      </body>
    </html>
  );
}

export function ErrorBoundary() {
  // A page refused before the root loader ran brings that loader's data for the chrome.
  const refused = refusedRootDataFrom(useRouteError());
  return (
    <RefusedRootDataContext.Provider value={refused}>
      <ErrorDocument />
    </RefusedRootDataContext.Provider>
  );
}

function ErrorDocument() {
  useScrollPlaces();
  const nonce = useNonce();
  const { theme, preference, setPreference, toggleTheme } = useThemePreference();
  const error = useRouteError();
  // Present when the root loader ran and a page below it failed, or when the area gate refused the
  // page; undefined when the root loader itself failed, and then the header renders signed out.
  const rootData = useRootData();
  forgetRootUserOnAuthError(error);
  const rootUser = useRootUser();
  const colour = shownAppColour(rootData?.userProfile);
  const title =
    isRouteErrorResponse(error) && error.status === 404
      ? "We cannot find that page"
      : "This page did not load";
  // The root boundary replaces the whole document, so it must render html and body itself. It
  // keeps the normal chrome (header for the user's state, bottom bar on a phone) and the error
  // state gives one way back.
  return (
    <html
      className={cx(theme === "dark" ? "dark" : undefined, preHydrationChrome)}
      data-colour={colour ?? undefined}
      data-look={APP_LOOK}
      data-theme={theme}
      lang={DOCUMENT_LANG}
    >
      <head>
        <meta charSet="utf-8" />
        <meta content="width=device-width,initial-scale=1,viewport-fit=cover" name="viewport" />
        <meta name="color-scheme" content="light dark" />
        <title>{`${title} | Flump`}</title>
        <Meta />
        <Links />
        {colour ? <AppColourSheet colour={colour} /> : null}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {/* The Pause motion choice, applied before paint so no orb starts moving (G6, R5). */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: MOTION_INIT_SCRIPT }} />
        {/* The tablet side menu left collapsed, so the page is drawn once at its width. */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: SIDE_MENU_INIT_SCRIPT }} />
      </head>
      <body
        className={css({
          backgroundColor: "surface.canvas",
          color: "text.primary",
          minHeight: "100dvh",
          margin: "0",
        })}
      >
        <ThemeContext.Provider value={{ theme, preference, setPreference, toggleTheme }}>
          <RolloutFeaturesContext.Provider value={rootData?.features ?? null}>
            <ResponsiveProvider serverIsMobile={rootData?.isMobileClient}>
              <WaitingImportsContext.Provider value={rootData?.waitingImports ?? 0}>
                {/* useRootUser keeps a signed-in reader's shell when the root data was lost (P17). */}
                <ExampleContext.Provider value={rootData?.example ?? null}>
                  <AppShell user={rootUser}>
                    <RouteErrorBoundary headingLevel="h1" />
                  </AppShell>
                </ExampleContext.Provider>
              </WaitingImportsContext.Provider>
            </ResponsiveProvider>
          </RolloutFeaturesContext.Provider>
        </ThemeContext.Provider>
        <Scripts nonce={nonce} />
      </body>
    </html>
  );
}
