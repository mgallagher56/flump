/** The advert's name on its way from an advert's link, through signing up, to the terms page. */
import { ADVERT_PARAM, advertNamed } from "@flump/product/adverts";
import type { AdvertName } from "@flump/product/adverts";

const HOST = "https://path.invalid";

/** `path` with the advert's name on it, or as it was when there is none. */
export function withAdvert(path: string, advert: AdvertName | null): string {
  if (advert === null) {
    return path;
  }
  const url = new URL(path, HOST);
  url.searchParams.set(ADVERT_PARAM, advert);
  return `${url.pathname}${url.search}`;
}

export const advertIn = (path: string): AdvertName | null =>
  advertNamed(new URL(path, HOST).searchParams.get(ADVERT_PARAM));

/** `path` without any advert's name. Every other part keeps the form it came in. */
export function withoutAdvert(path: string): string {
  const url = new URL(path, HOST);
  if (!url.searchParams.has(ADVERT_PARAM)) {
    return path;
  }
  url.searchParams.delete(ADVERT_PARAM);
  return `${url.pathname}${url.search}`;
}
