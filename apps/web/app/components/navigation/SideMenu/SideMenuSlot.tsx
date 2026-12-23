import { useEffect, useLayoutEffect, useState } from "react";
import type { FC } from "react";
import { loadedSideMenu, loadSideMenu } from "./sideMenuCode";
import { restoreSideMenuRail } from "./sideMenuRail";
import { sideMenuPanel, sideMenuPlace } from "./SideMenuSlot.styles";

/**
 * The side menu's place beside the page. Its code is already in on a page that loaded with the
 * menu; it is fetched here when the menu first appears later (set-up finishing) or the first fetch
 * failed. Until then the place shows what the server sent, whose links work without it, or nothing.
 */
export const SideMenuSlot: FC = () => {
  const [{ Menu }, setCode] = useState(() => ({ Menu: loadedSideMenu() }));
  useEffect(() => {
    if (Menu) {
      return;
    }
    let live = true;
    loadSideMenu().then(
      (Late) => {
        if (live) {
          setCode({ Menu: Late });
        }
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [Menu]);
  // The error page draws a new <html>, which the head script does not run for.
  useLayoutEffect(restoreSideMenuRail, []);
  return (
    <div className={sideMenuPlace()} data-side-menu-place="">
      {Menu ? (
        <Menu />
      ) : (
        <nav
          aria-label="Main menu"
          className={sideMenuPanel()}
          // Empty, and never compared with the server's page, so hydration leaves its menu in place.
          dangerouslySetInnerHTML={{ __html: "" }}
          data-side-menu=""
          suppressHydrationWarning
        />
      )}
    </div>
  );
};
