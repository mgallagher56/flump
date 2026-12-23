import { PHONE } from "@flump/product";

const APP_LINK = `${PHONE.scheme}://`;

export const afterScheme = (url: string) =>
  url.startsWith(APP_LINK) ? url.slice(APP_LINK.length).replace(/^\//, "") : null;

export const barePath = (path: string) => afterScheme(path) ?? path.replace(/^\//, "");
