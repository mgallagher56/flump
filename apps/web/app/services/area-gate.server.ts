import type { FeatureKey } from "@flump/api-contract";
import type { MiddlewareFunction } from "react-router";
import { data } from "react-router";
import { getAuthSession } from "~/utils/auth.server";
import { isFeatureOn } from "~/utils/rollout";
import type { RouteErrorPayload } from "./backend-error";
import { loadRootFeatures } from "./root-features.server";

/**
 * The page paths each rollout flag closes, most specific first. Only page loads (GET, documents
 * and their `.data` reads) are matched: a save goes to the backend, whose own gate refuses an area
 * that is off, and the accounts list's action saves the account forms of every area.
 */
const AREA_PAGES: ReadonlyArray<readonly [RegExp, FeatureKey]> = [
  [/^\/app\/accounts\/history(\/|$)/, "netWorthHistory"],
  [/^\/app\/accounts(\/|$)/, "accountsList"],
  [/^\/app\/budget(\/|$)/, "budget"],
  [/^\/app\/take-home(\/|$)/, "pay"],
  [/^\/app\/savings(\/|$)/, "savings"],
  [/^\/app\/forecast(\/|$)/, "savings"],
  [/^\/app\/pension(\/|$)/, "pension"],
  [/^\/app\/retirement(\/|$)/, "retirement"],
  [/^\/app\/debt(\/|$)/, "debt"],
  [/^\/app\/mortgage-estimates(\/|$)/, "mortgageEstimates"],
  [/^\/app\/mortgage(\/|$)/, "mortgage"],
  [/^\/app\/self-assessment(\/|$)/, "selfAssessment"],
  [/^\/app\/tax(\/|$)/, "selfAssessment"],
  [/^\/app\/invoicing(\/|$)/, "workLog"],
  [/^\/app\/imports(\/|$)/, "imports"],
  [/^\/app\/plus(\/|$)/, "plus"],
  [/^\/tools(\/|$)/, "calculators"],
  [/^\/household\/join(\/|$)/, "household"],
];

/** The rollout flag a page path belongs to, or undefined for a page that belongs to none. */
export function areaOfPath(pathname: string): FeatureKey | undefined {
  // A client navigation reads `<page>.data`; the page is the same.
  const page = pathname.replace(/\.data$/, "").replace(/\/_root$/, "");
  return AREA_PAGES.find(([pattern]) => pattern.test(page))?.[1];
}

/**
 * Answers a page of an area that is off for this person (rollout flags) as a missing page that is
 * coming soon (status 404, the area named for the "Coming soon" page), before any loader runs, as
 * the backend answers its routes. Signed out, or with the flags unknown, the
 * page goes ahead: the backend still refuses an area that is off, so this is never the only lock.
 */
export const areaGateMiddleware: MiddlewareFunction<Response> = async (args, next) => {
  const { request } = args;
  if (request.method !== "GET") {
    return next();
  }
  const area = areaOfPath(new URL(request.url).pathname);
  if (area === undefined) {
    return next();
  }
  const session = await getAuthSession(args, { ensureSignedIn: false });
  if (!session.accessToken) {
    return next();
  }
  const features = await loadRootFeatures(session.accessToken, request.signal);
  if (!isFeatureOn(features, area)) {
    const payload: RouteErrorPayload = { kind: "not-found", comingSoon: area };
    throw data(payload, { status: 404 });
  }
  return next();
};
