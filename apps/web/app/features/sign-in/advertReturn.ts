import { advertNamed } from "@flump/business-details/adverts";
import { ADVERT_PARAM } from "@flump/product/adverts";
import type { AdvertName } from "@flump/product/adverts";

const HOST = "https://path.invalid";

const pathOf = ({ pathname, search }: URL) => `${pathname.replace(/^\/+/, "/")}${search}`;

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

export function withoutAdvert(path: string): string {
  const url = new URL(path, HOST);
  if (!url.searchParams.has(ADVERT_PARAM)) {
    return path;
  }
  url.searchParams.delete(ADVERT_PARAM);
  return pathOf(url);
}
