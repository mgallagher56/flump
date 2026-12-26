import { COOKIES } from "@flump/product";
import { ADVERT_REFUSED, ADVERTS } from "@flump/product/adverts";
import type { AdvertName } from "@flump/product/adverts";

/** `value` when it is one of our adverts' names, else null. */
export const advertNamed = (value: string | null | undefined): AdvertName | null =>
  ADVERTS.find((name) => name === value) ?? null;

/** What the cookie says, from a `Cookie` header or `document.cookie`: null when it says nothing. */
export function advertChoice(cookies: string): AdvertName | typeof ADVERT_REFUSED | null {
  const start = `${COOKIES.advert}=`;
  const pair = cookies
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(start));
  const value = pair?.slice(start.length);
  return value === ADVERT_REFUSED ? ADVERT_REFUSED : advertNamed(value);
}

/**
 * A `Set-Cookie` value, or one for `document.cookie`. The website asks and the web app reads the
 * answer at sign-up, so the cookie belongs to `site` and every address under it. Anywhere else (a
 * preview, a developer's machine) it belongs to the one host.
 */
export function advertCookie(
  value: AdvertName | typeof ADVERT_REFUSED | "",
  days: number,
  { hostname, protocol, site }: { hostname: string; protocol: string; site: string },
): string {
  const shared = hostname === site || hostname.endsWith(`.${site}`);
  return [
    `${COOKIES.advert}=${value}`,
    "Path=/",
    `Max-Age=${days * 24 * 60 * 60}`,
    "SameSite=Lax",
    ...(shared ? [`Domain=${site}`] : []),
    ...(protocol === "https:" ? ["Secure"] : []),
  ].join("; ");
}
