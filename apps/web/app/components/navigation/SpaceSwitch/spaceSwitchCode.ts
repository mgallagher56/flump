import type { FC } from "react";
import { holdHydration } from "~/utils/holdHydration";

let loaded: FC | undefined;

/** As the tablet side menu's (`sideMenuCode`): few people have a business, and every page counts. */
export async function loadSpaceSwitch(): Promise<FC> {
  loaded ??= (await import("./SpaceSwitch")).SpaceSwitch;
  return loaded;
}

export function loadedSpaceSwitch(): FC | undefined {
  return loaded;
}

// The server's page has the switch: fetch its code now, beside the page's own.
if (typeof document !== "undefined" && document.querySelector("[data-space-switch]")) {
  holdHydration(loadSpaceSwitch());
}
