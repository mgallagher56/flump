/**
 * Security response headers (E20-N1). Applied by the root middleware to every document,
 * `.data` and resource-route response.
 *
 * HSTS has no `preload` (D8-B). The CSP here is the `frame-ancestors 'none'` default for every
 * response; HTML documents replace it with the full enforced nonce policy (`csp.server.ts`,
 * BE-07 M8), which carries `frame-ancestors 'none'` itself.
 */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
};

/**
 * Default policy for responses that are not documents and that the app did not give a CSP
 * (E20-N11 follow-up, see "Responses outside the middleware" in docs/security/headers-and-csp.md).
 * Applied by `applySecurityHeaders` and `server/securityHeaders.ts`, in place of the
 * `frame-ancestors`-only default, and only for the types `wantsNonDocumentCsp` lists. Never part of
 * `SECURITY_HEADERS`.
 */
export const NON_DOCUMENT_CSP = "frame-ancestors 'none'; default-src 'none'; base-uri 'none'";

/**
 * Content types that get `NON_DOCUMENT_CSP` instead of the `frame-ancestors`-only default when the
 * app did not set its own CSP. An ALLOW-list on purpose: every type here is data or a passive
 * subresource that is never rendered as a document and never runs script, so `default-src 'none'`
 * cannot break anything.
 *
 * Deliberately NOT listed (they keep the `frame-ancestors`-only default):
 * - `text/html`, `application/xhtml+xml`, `image/svg+xml`, `*xml`: documents. A blanket
 *   `default-src 'none'` would break inline styles and scripts they legitimately contain.
 * - JavaScript: a CSP on a script response is ignored for `<script>`, but it IS the policy of a
 *   Worker or Service Worker created from that script (its `connect-src` falls back to
 *   `default-src 'none'`), so it could silently break a future worker.
 * - Raster images: inert, and a direct visit renders through the browser's image viewer, whose
 *   inline styles `default-src 'none'` blocks (Chromium logs "Applying inline style violates"
 *   errors and loses the viewer styling; verified). No security gain, so no policy.
 * - `application/pdf` (Chrome's viewer breaks under `default-src 'none'`), `octet-stream`, `wasm`
 *   and any other type.
 *
 * A MISSING Content-Type qualifies only on an error status (>= 400): Bun adds the default
 * `text/plain` of `new Response("Bad Request")` when serialising, not in `headers`, so the
 * document-level CSRF 400 reaches this middleware without a type, and an untyped error body is the
 * one a browser might sniff. 204, 304 and redirects have no body and keep the default.
 */
export function wantsNonDocumentCsp(contentType: string | undefined, status = 200): boolean {
  const type = contentType?.split(";")[0]?.trim().toLowerCase();
  if (!type) {
    return status >= 400;
  }
  if (type === "application/json" || type.endsWith("+json")) {
    return true;
  }
  if (type === "text/plain" || type === "text/css" || type === "text/x-script") {
    return true;
  }
  if (type.startsWith("font/")) {
    return true;
  }
  return false;
}

const CSP = "Content-Security-Policy";

/**
 * The opener policy for HTML documents while the Google Drive Picker is set up
 * (`driveReceiptsConfig`). Google's sign-in opens a popup that hands the access token back through
 * `window.opener`; under `same-origin` the browser cuts that link, so the popup stays blank and
 * "Choose from Google Drive" never gets a token. `same-origin-allow-popups` keeps the page isolated
 * from any window that opens it, and keeps the link only to popups the page opens itself.
 *
 * Site-wide on documents, as the Picker's CSP sources are: a policy belongs to the document, and
 * the app moves to Self Assessment without loading a new one.
 */
const DRIVE_PICKER_OPENER_POLICY = "same-origin-allow-popups";

/** Returns the response with the opener policy that lets Google's sign-in popup answer. */
export function allowGoogleSignInPopup(response: Response): Response {
  return withHeaders(response, (headers) => {
    headers.set("Cross-Origin-Opener-Policy", DRIVE_PICKER_OPENER_POLICY);
  });
}

function withHeaders(response: Response, apply: (headers: Headers) => void): Response {
  try {
    apply(response.headers);
    return response;
  } catch {
    const headers = new Headers(response.headers);
    apply(headers);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
}

/**
 * Returns the response with the security headers set, keeping a CSP the route set itself. Mutates in
 * place when the headers are writable; otherwise (e.g. a `Response.redirect`) returns a copy with
 * the same body and status.
 */
export function applySecurityHeaders(response: Response): Response {
  return withHeaders(response, (headers) => {
    const ownCsp = headers.get(CSP);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      headers.set(name, value);
    }
    if (ownCsp !== null) {
      headers.set(CSP, ownCsp);
    } else if (wantsNonDocumentCsp(headers.get("Content-Type") ?? undefined, response.status)) {
      headers.set(CSP, NON_DOCUMENT_CSP);
    }
  });
}

/**
 * Cache policy for everything that runs through the middleware pipeline (documents, `.data`,
 * resource routes). There is deliberately NO public-cacheable allow-list: the root loader returns
 * the user, profile and access token for every route (including `/tools`) and may append a
 * refreshed session `Set-Cookie`, so every HTML and `.data` response is user-specific. Static
 * assets are served before the middleware and keep their own caching.
 *
 * Rules, in order:
 * 1. A response that sets a cookie is always `no-store`.
 * 2. A route's own Cache-Control is kept only if it already contains `no-store` or `private`.
 *    A weaker value (`public`, `max-age`, ...) is replaced with `no-store`.
 * 3. Anything not marked `no-store` (a kept `private`) gets `Vary: Cookie`, so a cache can never
 *    serve one visitor's response to another.
 *
 * A future cacheable public page needs an explicit, reviewed opt-in (a route that does not load
 * user data plus a change here), never an implicit default.
 */
export function applyCachePolicy(response: Response): Response {
  const cacheControl = response.headers.get("Cache-Control") ?? "";
  const setsCookie = response.headers.getSetCookie().length > 0;
  const keepsOwn = !setsCookie && /\b(no-store|private)\b/i.test(cacheControl);
  const noStore = !keepsOwn || /\bno-store\b/i.test(cacheControl);
  if (keepsOwn && noStore) {
    return response;
  }
  return withHeaders(response, (headers) => {
    if (!keepsOwn) {
      headers.set("Cache-Control", "no-store");
      headers.set("Pragma", "no-cache");
    } else if (!/\bcookie\b/i.test(headers.get("Vary") ?? "")) {
      headers.append("Vary", "Cookie");
    }
  });
}
