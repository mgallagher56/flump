import { SITE_ORIGINS } from "@flump/business-details";
import { advertChoice, advertCookie } from "@flump/business-details/adverts";
import type { ADVERT_REFUSED, AdvertName } from "@flump/product/adverts";

/** What this browser remembers about adverts: a name they accepted, "no", or nothing. */
export type AdvertAnswer = AdvertName | typeof ADVERT_REFUSED;

const EVENT = "flump:advert";
const SITE = new URL(SITE_ORIGINS.marketing).hostname;

/** An accepted name is kept for 30 days, and a "no" for six months, so that we do not ask again. */
const ACCEPTED_DAYS = 30;
const REFUSED_DAYS = 183;

export const readAdvertAnswer = (): AdvertAnswer | null => advertChoice(document.cookie);

/** `null` forgets the answer. */
export function saveAdvertAnswer(answer: AdvertAnswer | null): void {
  const days = answer === null ? 0 : answer === "no" ? REFUSED_DAYS : ACCEPTED_DAYS;
  const { hostname, protocol } = window.location;
  // oxlint-disable-next-line unicorn/no-document-cookie -- the Cookie Store API is not in every browser we support
  document.cookie = advertCookie(answer ?? "", days, { hostname, protocol, site: SITE });
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeAdvertAnswer(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
