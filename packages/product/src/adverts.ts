/** The names our adverts go by; before changing them read docs/audit/plans/decisions/2026-12-26-measure-our-adverts.md. */
export const ADVERTS = ["meta-budget-jan"] as const;
export type AdvertName = (typeof ADVERTS)[number];

/** The part of an advert's link that holds its name. */
export const ADVERT_PARAM = "campaign";

/** What the website's cookie holds after a no. After a yes it holds the advert's name. */
export const ADVERT_REFUSED = "no";
