/**
 * The cross-domain session presence cookie (`@flump/finance-engine/session-presence`). It reaches
 * only the storage driver, so the marketing header, on every page, carries no engine code;
 * `session-presence.test.ts` keeps it that way.
 */
import { COOKIES } from "@flump/product";
import { getStorageDriver, parseCookieValue } from "./storage-driver.js";

export const SESSION_PRESENCE_COOKIE = COOKIES.sessionPresence;

/**
 * Checks whether an active user session exists based on the cross-domain presence cookie.
 */
export function hasSessionPresenceCookie(rawCookie?: string): boolean {
  if (rawCookie !== undefined) {
    return parseCookieValue(rawCookie, SESSION_PRESENCE_COOKIE) === "1";
  }
  return getStorageDriver().getCookie(SESSION_PRESENCE_COOKIE) === "1";
}

/**
 * The same check on the browser's own cookie string. It needs no storage driver, so the marketing
 * site, which reads the cookie on every page, does not load one.
 */
export const isSessionInCookies = (cookies: string): boolean =>
  cookies.split("; ").includes(`${SESSION_PRESENCE_COOKIE}=1`);

/**
 * Sets or clears the presence cookie (flump_has_session=1), host-only unless a domain is passed.
 */
export function setSessionPresenceCookie(active: boolean): void {
  const driver = getStorageDriver();
  if (active) {
    driver.setCookie(SESSION_PRESENCE_COOKIE, "1", 2_592_000);
  } else {
    driver.removeCookie(SESSION_PRESENCE_COOKIE);
  }
}
