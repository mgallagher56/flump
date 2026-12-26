import { STORAGE_KEYS } from "@flump/product";

/**
 * A record of the sections the person opened or closed, as the theme key is of the theme they
 * picked: written only when they press one, and listed on the cookies page.
 */
export const SECTION_OPEN_STORAGE_KEY = STORAGE_KEYS.sectionOpen;

/** localStorage, or null on the server and where the browser blocks it. */
export function localStorageOrNull(): Storage | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}
