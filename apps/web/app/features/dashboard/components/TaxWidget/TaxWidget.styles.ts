import { cva } from "@repo/ui/styled-system/css";

/**
 * The tax figure with its "Unverified estimate" badge beside it; the badge wraps under at 320px.
 * The badge sits on the figure's baseline, not its middle: centred, it rose to 8px under the
 * working button in the label row above, and two bordered boxes need 12px between them.
 */
export const taxFigure = cva({
  base: { display: "inline-flex", alignItems: "baseline", flexWrap: "wrap", gap: "8px" },
});

/**
 * The badge as a button: no chrome of its own (the badge draws the pill), above the card's
 * stretched link so a tap opens the sentence and does not follow the link.
 */
export const taxBadgeButton = cva({
  base: {
    position: "relative",
    zIndex: "1",
    display: "inline-flex",
    // Never wider than the card: in two columns at 320px the pill's words wrap inside it rather
    // than running past the card's edge (the badge itself does not wrap).
    maxWidth: "100%",
    "& > *": { whiteSpace: "normal", textAlign: "start" },
    padding: "0",
    margin: "0",
    border: "none",
    background: "none",
    borderRadius: "full",
    cursor: "pointer",
    color: "inherit",
    _hover: { "& > *": { borderColor: "border.strong" } },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
  },
});

/** The full "Unverified estimate" sentence in the badge's popover. */
export const taxNoticeText = cva({
  base: { margin: "0", textStyle: "body.sm", color: "text.secondary" },
});
