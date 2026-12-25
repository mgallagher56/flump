import { featureAllowedInCountry } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import type { MiddlewareFunction } from "react-router";
import { data } from "react-router";
import { appColoursHref } from "~/features/app-colours/appColours.server";
import { getAuthSession } from "~/utils/auth.server";
import { isMobileRequest } from "~/utils/isMobileRequest";
import { getMarketingUrl } from "~/utils/marketingUrl";
import { isFeatureOn } from "~/utils/rollout";
import type { RolloutFeatures } from "~/utils/rollout";
import type { RouteErrorPayload } from "./backend-error";
import { loadRootFeatures } from "./root-features.server";
import { loadRootProfile } from "./root-profile.server";
import { standInRootData } from "./standInSession.server";

/**
 * The page paths each rollout flag closes, most specific first. Only page loads (GET, documents
 * and their `.data` reads) are matched: a save goes to the backend, whose own gate refuses an area
 * that is off, and the accounts list's action saves the account forms of every area.
 *
 * Only paths that draw a page belong here: a refusal is drawn by the page's error boundary, and a
 * route with a loader and no page would send the raw payload instead. So `/app/tax` and
 * `/app/forecast` (redirects to listed pages) and the receipt files under `/app/tax` and
 * `/app/business` (refused by the backend's own gate) are not.
 */
const AREA_PAGES: ReadonlyArray<readonly [RegExp, FeatureKey]> = [
  [/^\/app\/accounts\/history(\/|$)/, "netWorthHistory"],
  [/^\/app\/accounts\/your-year(\/|$)/, "yourYear"],
  [/^\/app\/accounts(\/|$)/, "accountsList"],
  [/^\/app\/budget(\/|$)/, "budget"],
  [/^\/app\/clear-view(\/|$)/, "clearView"],
  [/^\/app\/split-costs(\/|$)/, "splitCosts"],
  [/^\/app\/connect-ai(\/|$)/, "connectAi"],
  [/^\/app\/year-plan(\/|$)/, "yearPlan"],
  [/^\/app\/plan-a-change(\/|$)/, "plans"],
  [/^\/app\/business(?!\/receipts\/)(\/|$)/, "business"],
  [/^\/app\/take-home(\/|$)/, "pay"],
  [/^\/app\/savings(\/|$)/, "savings"],
  [/^\/app\/pension(\/|$)/, "pension"],
  [/^\/app\/retirement(\/|$)/, "retirement"],
  [/^\/app\/debt(\/|$)/, "debt"],
  [/^\/app\/mortgage-estimates(\/|$)/, "mortgageEstimates"],
  [/^\/app\/mortgage(\/|$)/, "mortgage"],
  [/^\/app\/self-assessment(\/|$)/, "selfAssessment"],
  [/^\/app\/invoicing(\/|$)/, "workLog"],
  [/^\/app\/imports(\/|$)/, "imports"],
  [/^\/app\/plus(\/|$)/, "plus"],
  [/^\/tools(\/|$)/, "calculators"],
  // Not `/join/<token>`: stopping there would leave the secret in the address bar.
  [/^\/household\/join\/?$/, "household"],
  [/^\/plus\/join\/?$/, "plusForTwo"],
  [/^\/app\/view-access(\/|$)/, "viewAccess"],
  // `/view` and `/view/<id>` stay open: a viewer can always see who shares with them and leave.
  [/^\/view\/join\/?$/, "viewAccess"],
];

/** The address as the router matches it: letter case and escapes such as `%2D` make no difference. */
function asMatched(pathname: string): string {
  try {
    return decodeURIComponent(pathname).toLowerCase();
  } catch {
    return pathname.toLowerCase();
  }
}

/** The rollout flag a page path belongs to, or undefined for a page that belongs to none. */
export function areaOfPath(pathname: string): FeatureKey | undefined {
  const page = asMatched(pathname);
  return AREA_PAGES.find(([pattern]) => pattern.test(page))?.[1];
}

interface FramePerson {
  profile: Awaited<ReturnType<typeof loadRootProfile>> | null;
  features: RolloutFeatures;
  pathname: string;
  signal: AbortSignal;
}

/** What else the page's frame shows, read as the root loader reads it. */
type ReadFrameData = (
  accessToken: string,
  person: FramePerson,
) => Promise<Partial<NonNullable<RouteErrorPayload["rootData"]>>>;

/**
 * Answers a page of an area that is off for this person (rollout flags) as a missing page that is
 * coming soon (status 404, the area named for the "Coming soon" page), before any loader runs, as
 * the backend answers its routes. Signed out, or with the flags unknown, the
 * page goes ahead: the backend still refuses an area that is off, so this is never the only lock.
 * No loader has run, so the refusal carries what the error page would read from the root loader:
 * whether the area is closed for good by the person's country, and the chrome's data (the user,
 * profile and flags), without which the header reads as signed out.
 */
export const areaGate =
  (readFrameData: ReadFrameData): MiddlewareFunction<Response> =>
  async (args, next) => {
    const { request, url } = args;
    if (request.method !== "GET") {
      return next();
    }
    // `url` is the page's location: a client navigation's `<page>.data` read is matched as its page.
    const area = areaOfPath(url.pathname);
    if (area === undefined) {
      return next();
    }
    const session = await getAuthSession(args, { ensureSignedIn: false });
    if (!session.accessToken) {
      return next();
    }
    const features = await loadRootFeatures(session.accessToken, request.signal);
    if (!isFeatureOn(features, area)) {
      // The same read the terms gate made for this request. Not known: "coming soon", as in the UK.
      const profile = await loadRootProfile(
        args.context,
        session.accessToken,
        request.signal,
      ).catch((): null => null);
      // As the root loader: with no profile the flags are not used either.
      const shownFeatures = profile === null ? null : features;
      const ukOnly = !featureAllowedInCountry(area, profile?.country);
      const payload: RouteErrorPayload = {
        kind: "not-found",
        comingSoon: area,
        ...(ukOnly && { ukOnly }),
        rootData: {
          user: session.user,
          userProfile: profile,
          features: shownFeatures,
          appColoursHref: appColoursHref(shownFeatures),
          ...(await readFrameData(session.accessToken, {
            profile,
            features: shownFeatures,
            pathname: url.pathname,
            signal: request.signal,
          })),
          isMobileClient: isMobileRequest(request),
          marketingUrl: getMarketingUrl(request.url),
          ...(await standInRootData(session.accessToken)),
        },
      };
      throw data(payload, { status: 404 });
    }
    return next();
  };
