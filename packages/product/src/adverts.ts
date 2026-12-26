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

/** What the website's cookie holds after a no. After a yes it holds the advert's name. */
export const ADVERT_REFUSED = "no";
