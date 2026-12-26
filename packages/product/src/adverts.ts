/**
 * The names our adverts go by. An advert's link carries its name
 * (`flump.io/?campaign=meta-budget-jan`), and a name that is not listed here is ignored everywhere,
 * so nobody can put words of their own into an account. Everyone who sees an advert gets the same
 * name: never list one made for a single person.
 *
 * Add a name before its advert starts, in lower case with hyphens. The website and the server read
 * the list when they are built, so a new name works from the next release. Take none away while
 * accounts still hold it, or while its link may still be pressed.
 */
export const ADVERTS = ["meta-budget-jan"] as const;
export type AdvertName = (typeof ADVERTS)[number];

/** The part of an advert's link that holds its name. */
export const ADVERT_PARAM = "campaign";

/** The website's cookie: an advert's name once somebody accepts it, or `ADVERT_REFUSED`. */
export const ADVERT_COOKIE = "flump_advert";
export const ADVERT_REFUSED = "no";

/** `value` when it is one of our adverts' names, else null. */
export const advertNamed = (value: string | null | undefined): AdvertName | null =>
  ADVERTS.find((name) => name === value) ?? null;

/** What the cookie says, from a `Cookie` header or `document.cookie`: null when it says nothing. */
export function advertChoice(cookies: string): AdvertName | typeof ADVERT_REFUSED | null {
  const start = `${ADVERT_COOKIE}=`;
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
    `${ADVERT_COOKIE}=${value}`,
    "Path=/",
    `Max-Age=${days * 24 * 60 * 60}`,
    "SameSite=Lax",
    ...(shared ? [`Domain=${site}`] : []),
    ...(protocol === "https:" ? ["Secure"] : []),
  ].join("; ");
}
