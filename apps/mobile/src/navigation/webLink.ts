import { sitePage } from "./sitePage";

/** A link to the website: where it goes, and whether that is the page itself. */
export interface WebLink {
  readonly url: string;
  /** False when this build has no web app address and the link goes to the marketing home page. */
  readonly exact: boolean;
}

/**
 * The same page on the website. Without the web app's address in this build, the marketing site's
 * home page, rather than a page that may not exist there; `exact` says which, so the button can say
 * truthfully where it goes.
 */
export const webLink = (
  origins: { readonly marketingOrigin: string; readonly webAppOrigin: string | null },
  route: string,
): WebLink =>
  origins.webAppOrigin
    ? { url: `${origins.webAppOrigin}${route}`, exact: true }
    : { url: sitePage(origins.marketingOrigin, "/"), exact: false };
