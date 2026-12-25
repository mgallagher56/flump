import type { MiddlewareFunction } from "react-router";
import { redirect } from "react-router";
import { TERMS_ACCEPTANCE_PATH } from "~/features/sign-in/returnPaths";
import { getAuthSession } from "~/utils/auth.server";
import { isTermsNotAccepted } from "./backend-error";
import { loadRootProfile } from "./root-profile.server";

export { isTermsNotAccepted };

/**
 * A private link with its secret still in the address. Its loader only moves the secret into a
 * cookie and goes on to the page, which the gate does check. Stopping here instead would leave the
 * secret in the address bar, the history or the terms page's `next`.
 */
const LINK_WITH_TOKEN = /^\/(?:household|plus|business|view)\/join\/[^/]+\/?$/;

/**
 * Paths the gate never checks: signing in and out, private links until their secret has left the
 * address, the erased-account page, the reminder email's unsubscribe page (turning emails off must
 * always work, signed in or not), the news sign-up and confirm pages (they need no account, and a
 * redirect would copy the confirm link's token), a group shared by its link (anyone with the link
 * may look), and resource routes that answer for themselves (the `/api` proxy passes the backend's
 * own 403 on).
 */
const UNGATED = [
  /^\/login\/?$/,
  /^\/logout\/?$/,
  /^\/callback\/?$/,
  /^\/signup\/?$/i,
  LINK_WITH_TOKEN,
  /^\/connect-app\/?$/,
  /^\/account-deleted\/?$/,
  /^\/email\/(unsubscribe|confirm|news)\/?$/,
  // Looking at a Split costs group by its share link. The secret is matched by its shape, so no
  // spelling of `/split/join`, which is checked, passes as one.
  /^\/split(\/[\w-]{43})?\/?$/,
  /^\/account\/export\/?$/,
  /^\/api(\/|$)/,
  /^\/healthz\/?$/,
  /^\/ping\/?$/,
  /^\/robots\.txt$/,
  /^\/csp-report\/?$/,
];

/**
 * Pages a person who has not agreed can still open: the ungated paths and the acceptance page
 * itself, which carries the download, delete and sign-out actions.
 */
export function isTermsExemptPath(pathname: string): boolean {
  return (
    pathname === TERMS_ACCEPTANCE_PATH ||
    pathname === `${TERMS_ACCEPTANCE_PATH}/` ||
    UNGATED.some((path) => path.test(pathname))
  );
}

/**
 * The acceptance page, coming back to this page (always a path on this site) afterwards. `url` is
 * React Router's `url` argument: the page's location without a client navigation's `.data` suffix
 * or `_routes` parameter.
 */
export function termsAcceptanceRedirect(url: URL): Response {
  const here = `/${url.pathname.replace(/^\/+/, "")}${url.search}`;
  return redirect(`${TERMS_ACCEPTANCE_PATH}?next=${encodeURIComponent(here)}`, {
    headers: { "Cache-Control": "no-store" },
  });
}

/**
 * The terms gate (terms acceptance). A signed-in page load reads the profile before any loader
 * runs (the root loader's own read, shared per request, so no extra call); when the backend answers
 * 403 `terms_not_accepted`, the request goes to the acceptance page and no other loader runs.
 * Client navigations (`.data` reads) are checked too, by their page's path (`url`); the root
 * loader, which reads the same profile, also redirects.
 */
export const termsGateMiddleware: MiddlewareFunction<Response> = async (args, next) => {
  const { request, url, context } = args;
  if (request.method !== "GET" || isTermsExemptPath(url.pathname)) {
    return next();
  }
  const session = await getAuthSession(args, {
    ensureSignedIn: false,
  });
  if (!session.accessToken || !session.user) {
    return next();
  }
  try {
    await loadRootProfile(context, session.accessToken, request.signal);
  } catch (error) {
    if (isTermsNotAccepted(error)) {
      throw termsAcceptanceRedirect(url);
    }
  }
  return next();
};
