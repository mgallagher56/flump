import { COOKIES } from "@flump/product";
import { isAllowedReturnPath } from "~/features/sign-in/returnPaths";
import type { AllowedReturnPath } from "~/features/sign-in/returnPaths";

/**
 * Where to come back to after "Sign in again". WorkOS ends the session and then sends the browser
 * only to an address on its list, compared whole, so the way back cannot go in that address: this
 * cookie keeps it. Written by `/logout`, read and cleared by the home page, which is where WorkOS
 * sends people. One of the allowed return paths and nothing about the person.
 */
const COOKIE_NAME = COOKIES.signInAgain;
const MAX_AGE_SECONDS = 10 * 60;

function cookie(request: Request, value: string, maxAge: number): string {
  const behindHttpsProxy =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase() === "https";
  const secure = new URL(request.url).protocol === "https:" || behindHttpsProxy ? "; Secure" : "";
  return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export const signInAgainCookie = (request: Request, path: AllowedReturnPath): string =>
  cookie(request, encodeURIComponent(path), MAX_AGE_SECONDS);

export const clearSignInAgainCookie = (request: Request): string => cookie(request, "", 0);

/** The page to come back to, or null when there is none or it is not an allowed one. */
export function readSignInAgainCookie(request: Request): AllowedReturnPath | null {
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const [name, value = ""] = part.trim().split("=");
    if (name === COOKIE_NAME) {
      try {
        const path = decodeURIComponent(value);
        return isAllowedReturnPath(path) ? path : null;
      } catch {
        return null;
      }
    }
  }
  return null;
}
