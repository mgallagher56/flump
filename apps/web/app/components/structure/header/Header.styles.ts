import { cva } from "@repo/ui/styled-system/css";

/**
 * The theme switch swaps at the shared navRoomy condition (1280px), never a raw breakpoint: from
 * navWide to navRoomy every group is inline, so the one 44px button leaves them room.
 */
export const compactOnly = cva({ base: { _navRoomy: { display: "none" } } });
export const wideOnly = cva({ base: { display: "none", _navRoomy: { display: "flex" } } });
