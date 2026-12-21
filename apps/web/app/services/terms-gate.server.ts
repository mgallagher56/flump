import type { MiddlewareFunction } from "react-router";
import { redirect } from "react-router";
import { TERMS_ACCEPTANCE_PATH } from "~/features/settings/account";
import { getAuthSession } from "~/utils/auth.server";
import { isTermsNotAccepted } from "./backend-error";
import { isUngatedPath } from "./invite-gate.server";
import { loadRootProfile } from "./root-profile.server";

export { isTermsNotAccepted };

/**
 * Pages a person who has not agreed can still open: the invite gate's ungated paths (sign-in and
 * out, invite links, the erased-account page, the data export download, resource routes) and the
 * acceptance page itself, which carries the download, delete and sign-out actions.
 */
export function isTermsExemptPath(pathname: string): boolean {
  return (
    pathname === TERMS_ACCEPTANCE_PATH ||
    pathname === `${TERMS_ACCEPTANCE_PATH}/` ||
    isUngatedPath(pathname)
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
 * runs (the invite gate's read, shared per request, so no extra call); when the backend answers
 * 403 `terms_not_accepted`, the request goes to the acceptance page and no other loader runs.
 * Runs after the invite gate, so an uninvited person sees "not invited" rather than the terms.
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
