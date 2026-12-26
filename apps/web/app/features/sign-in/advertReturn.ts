/** The advert's name on its way from an advert's link, through signing up, to the terms page. */
import { advertNamed } from "@flump/business-details/adverts";
import { ADVERT_PARAM } from "@flump/product/adverts";
import type { AdvertName } from "@flump/product/adverts";

const HOST = "https://path.invalid";

/**
 * The address as a path of this site. Reading an address resolves its dots, so `/.//elsewhere`
 * becomes `//elsewhere`, which a browser takes for another site: one slash keeps it here.
 */
const pathOf = ({ pathname, search }: URL) => `${pathname.replace(/^\/+/, "/")}${search}`;

/** `path` with the advert's name on it, or as it was when there is none. */
export function withAdvert(path: string, advert: AdvertName | null): string {
  if (advert === null) {
    return path;
  }
  const url = new URL(path, HOST);
  url.searchParams.set(ADVERT_PARAM, advert);
  return pathOf(url);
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
  return pathOf(url);
}
