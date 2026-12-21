/**
 * CSRF Origin check (E20-N1). Unsafe methods must prove they come from the app itself:
 * `Origin` equal to the app origin, or `Sec-Fetch-Site: same-origin`. A request carrying
 * neither header is rejected (round 4, open decision 1).
 */

const SAFE_METHODS = new Set(["GET", "HEAD"]);

/**
 * The origin the browser used to reach this app. Behind the platform proxy the public host
 * arrives in `x-forwarded-host`/`x-forwarded-proto`; this is the same logic the `/api/*` proxy
 * has always used (now shared from here, unchanged). Those headers are only as trustworthy as
 * the edge that sets them, and `Sec-Fetch-Site` is a browser-set forbidden header that does not
 * depend on them.
 */
export function expectedOrigin(request: Request): string {
  const url = new URL(request.url);
  const proto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() ||
    url.protocol.replace(":", "");
  const host =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host") ||
    url.host;
  return `${proto}://${host}`;
}

function isSafeMethod(method: string): boolean {
  return SAFE_METHODS.has(method.toUpperCase());
}

/** True when the request may proceed. GET and HEAD always pass. */
export function isSameOriginRequest(request: Request): boolean {
  if (isSafeMethod(request.method)) {
    return true;
  }
  if (request.headers.get("sec-fetch-site")?.toLowerCase() === "same-origin") {
    return true;
  }
  const origin = request.headers.get("origin");
  return origin !== null && origin === expectedOrigin(request);
}

export function csrfRejection(): Response {
  return new Response(null, { status: 403, headers: { "Cache-Control": "no-store" } });
}

/** The reminder email's unsubscribe page, the one path a cross-site POST may reach. */
const ONE_CLICK_UNSUBSCRIBE_PATH = "/email/unsubscribe";

/**
 * An RFC 8058 one-click unsubscribe: the POST a mail provider's servers send to the URL in a
 * reminder email's `List-Unsubscribe` header, with `List-Unsubscribe=One-Click` as a form body and
 * no Origin, Sec-Fetch-Site, cookie or CSRF token. Let through the origin check only for that exact
 * path, with a token in the query and a form body. Safe because the route's action can do one
 * thing, turn reminder emails off for whoever holds the token, uses no session, and the token is a
 * 32-byte secret only the email carries: a forged request needs the secret and can only stop
 * emails. Every other path stays checked. A `.data` POST to this route is let through too: the
 * root middleware passes React Router's `url` (the page's location, `.data` suffix removed), so
 * `/email/unsubscribe.data?token=...` is checked as `/email/unsubscribe?token=...` and reaches the
 * same action, which is acceptable for the reasons above (`middleware.server.test.ts` proves it
 * through React Router's handler). `url` defaults to the raw request URL.
 */
export function isOneClickUnsubscribe(request: Request, url = new URL(request.url)): boolean {
  if (request.method.toUpperCase() !== "POST") {
    return false;
  }
  if (url.pathname !== ONE_CLICK_UNSUBSCRIBE_PATH || !url.searchParams.get("token")) {
    return false;
  }
  const type = request.headers.get("content-type")?.toLowerCase() ?? "";
  return (
    type.startsWith("application/x-www-form-urlencoded") || type.startsWith("multipart/form-data")
  );
}
