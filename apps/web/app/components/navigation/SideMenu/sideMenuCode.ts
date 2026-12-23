import type { FC } from "react";
import { holdHydration } from "~/utils/holdHydration";

/** The menu once its code is in: before the first render on the server and in the browser. */
let loaded: FC | undefined;

/**
 * Loads the tablet side menu's code. The server and the browser both wait for it before they
 * render a page with the menu, so the menu is in the first HTML and its buttons work as soon as
 * the page is interactive, while the code stays out of what the page needs to draw. A Suspense
 * boundary would do neither: the server sends its fallback first, and the browser drops or holds
 * back the menu until after the rest of the page.
 */
export async function loadSideMenu(): Promise<FC> {
  loaded ??= (await import("./SideMenu")).SideMenu;
  return loaded;
}

export function loadedSideMenu(): FC | undefined {
  return loaded;
}

// The server's page has the menu: fetch its code now, beside the page's own.
if (typeof document !== "undefined" && document.querySelector("[data-side-menu]")) {
  holdHydration(loadSideMenu());
}
