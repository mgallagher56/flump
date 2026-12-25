import { cva } from "@repo/ui/styled-system/css";

/**
 * The theme switch swaps at the shared navRoomy condition (1344px), never a raw breakpoint: from
 * navWide to navRoomy every group is inline, so the one 44px button leaves them room.
 */
export const compactOnly = cva({ base: { _navRoomy: { display: "none" } } });
export const wideOnly = cva({ base: { display: "none", _navRoomy: { display: "flex" } } });

/** The row of an area's pages goes where the side menu shows, which lists them already. */
export const notBesideSideMenu = cva({ base: { _navSide: { display: "none" } } });

/** Holds the example bar's place, in its colour, for the moment before the bar itself arrives. */
export const exampleBarComing = cva({
  base: { minHeight: "3.25rem", backgroundColor: "text.primary" },
});
