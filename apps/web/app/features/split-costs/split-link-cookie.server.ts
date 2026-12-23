import { SplitLinkToken } from "@flump/api-contract";
import { COOKIES } from "@flump/product";

/**
 * A share link's secret between opening `/split/<token>` and looking at the group on `/split`.
 * HttpOnly (no script sees it), so the secret is never in the address bar, a Referer or the browser's
 * history. Not limited to `/split`: a browser does not count `/split.data`, which a click on that
 * page reads, as under it. A week, so the page can be opened again without
 * the message it came in. One at a time: opening another group's link replaces it.
 */
const COOKIE_NAME = COOKIES.splitLink;
const MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

function cookie(request: Request, value: string, maxAge: number): string {
  const behindHttpsProxy =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() === "https";
  const secure = new URL(request.url).protocol === "https:" || behindHttpsProxy ? "; Secure" : "";
  return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export const splitLinkCookie = (request: Request, token: string): string =>
  cookie(request, token, MAX_AGE_SECONDS);

export const clearSplitLinkCookie = (request: Request): string => cookie(request, "", 0);

/** The secret from the cookie, or null when absent or not shaped like one. */
export function readSplitLinkCookie(request: Request): string | null {
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === COOKIE_NAME) {
      const token = SplitLinkToken.safeParse(rest.join("="));
      return token.success ? token.data : null;
    }
  }
  return null;
}
