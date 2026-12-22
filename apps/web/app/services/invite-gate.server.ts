import type { MiddlewareFunction } from "react-router";
import { redirect } from "react-router";
import { clearInviteCookie, readInviteCookie } from "~/features/invites/invite-cookie.server";
import { redeemInvite } from "~/features/invites/redeem-invite.server";
import { offerDataDownload } from "~/features/settings/exportSummary.server";
import { getAuthSession } from "~/utils/auth.server";
import { BackendError } from "./backend-error";
import { isInviteOnly } from "./beta-mode.server";
import { loadRootProfile } from "./root-profile.server";
import { throwRouteError } from "./route-error.server";

/**
 * A private link with its secret still in the address. Its loader only moves the secret into a
 * cookie and goes on to the page, which the gates do check. Stopping here instead would leave the
 * secret in the address bar, the history or the terms page's `next`.
 */
const LINK_WITH_TOKEN = /^\/(?:household|plus)\/join\/[^/]+\/?$/;

/**
 * Paths the gate never checks: signing in and out, invite links (an uninvited person must reach
 * them to join), other private links until their secret has left the address, the erased-account
 * page, the reminder email's unsubscribe page (turning emails off must always work, signed in or
 * not), the news sign-up and confirm pages (they need no account, and a redirect would copy the
 * confirm link's token), a group shared by its link (anyone with the link may look), and resource
 * routes that answer for themselves (the
 * `/api` proxy passes the backend's own 403 on).
 */
const UNGATED = [
  /^\/login\/?$/,
  /^\/logout\/?$/,
  /^\/callback\/?$/,
  /^\/signup\/?$/i,
  /^\/invite(\/|$)/,
  LINK_WITH_TOKEN,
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

/** True for a path the invite gate never checks (shared with the terms gate). */
export function isUngatedPath(pathname: string): boolean {
  return UNGATED.some((path) => path.test(pathname));
}

/** The same page, always on this site: leading slashes collapse so `//host` is never a target. */
function samePage(url: URL): string {
  return `/${url.pathname.replace(/^\/+/, "")}${url.search}`;
}

/**
 * A page read the gate checks: a GET of a gated page. `url` is React Router's `url` argument, the
 * page's location, so a client navigation's `.data` read is checked as its page.
 */
function isGatedPageRead(request: Request, url: URL): boolean {
  return request.method === "GET" && !isUngatedPath(url.pathname);
}

/**
 * The invite gate. While the beta is invite-only, a signed-in page load reads the profile before
 * any loader runs; when the backend answers 403 `not_invited`, the request stops here and the
 * root error boundary shows the one "not invited" page. No other route's loader runs, so its data
 * never reaches the browser. The profile read is the root loader's own (shared per request), so
 * the check costs no extra call. While the beta is open the gate does nothing, as before.
 *
 * Client navigations (`.data` reads) are checked as their page, so the same page shows; every
 * backend read refuses an uninvited caller anyway.
 */
export const inviteGateMiddleware: MiddlewareFunction<Response> = async (args, next) => {
  const { request, url, context } = args;
  if (!isGatedPageRead(request, url) || !(await isInviteOnly())) {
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
    // Only "not invited" stops the request; any other failure is the root loader's to handle.
    if (!(error instanceof BackendError && error.kind === "not-invited")) {
      return next();
    }
    // A pending invite (sign-up did not come back to /invite): redeem it here once, then start
    // the page again. Joined opens the app; otherwise the cookie is dropped (so a rate limit is not
    // spent again on every page) and the page loads again as not invited, whose wording says to
    // open the link again while signed in.
    const token = readInviteCookie(request);
    if (token) {
      const outcome = await redeemInvite(session.accessToken, token, request.signal).catch(
        () => "busy" as const,
      );
      const hasAccess = outcome === "joined" || outcome === "already-member";
      throw redirect(hasAccess ? "/app" : samePage(url), {
        headers: { "Set-Cookie": clearInviteCookie(request), "Cache-Control": "no-store" },
      });
    }
    // The not-invited page offers "Download your data" only when there is something to download.
    throwRouteError(error, {
      offerDataDownload: await offerDataDownload(session.accessToken, request.signal),
    });
  }
  return next();
};
