import { cva } from "@repo/ui/styled-system/css";

/**
 * A tablet's bar at large text (768px at 200% text is 24rem). In rem against the bar, as the bar's
 * own large-text query is (TopBar.styles CRAMPED_BAR), so it follows the browser's text size.
 */
const LARGE_TEXT_BAR = "@container top-bar (max-width: 40rem)";

const HIDDEN_LABEL = {
  position: "absolute",
  width: "1px",
  height: "1px",
  overflow: "hidden",
  clipPath: "inset(50%)",
} as const;

/**
 * The top bar's Add button: from md, where the phone's round plus stops, so each width has one
 * (owner, 22 Dec 2026). 44px on a touch screen, as the bar's other controls.
 */
export const addSpot = cva({
  base: {
    display: { base: "none", md: "block" },
    flexShrink: "0",
    "& > button": {
      px: { base: "4", _navWide: "0", _navSpacious: "4" },
      width: { base: "auto", _navWide: "10", _navSpacious: "auto" },
      [LARGE_TEXT_BAR]: { px: "0", width: "10" },
      "@media (pointer: coarse)": { minHeight: "touch", minWidth: "touch" },
    },
  },
});

/**
 * The label shows on a tablet and from navSpacious. Between them every nav group is inline, so the
 * button is the plus alone and the label is only read out (as the pause and Accounts labels are).
 */
export const addLabel = cva({
  base: {
    _navWide: HIDDEN_LABEL,
    _navSpacious: {
      position: "static",
      width: "auto",
      height: "auto",
      overflow: "visible",
      clipPath: "none",
    },
    [LARGE_TEXT_BAR]: HIDDEN_LABEL,
  },
});
