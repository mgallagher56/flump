import type { IntroPicture } from "./IntroPicture";

export type IntroPictureComponent = typeof IntroPicture;

let fetched: IntroPictureComponent | null = null;

export const fetchedIntroPicture = (): IntroPictureComponent | null => fetched;

/** Asks for the example picture, which holds every drawing, apart from the page that opens it. */
export const fetchIntroPicture = async (): Promise<IntroPictureComponent> => {
  const module = await import("./IntroPicture");
  fetched = module.IntroPicture;
  return fetched;
};
