import { cva } from "@repo/ui/styled-system/css";

/**
 * The badge as a button: no chrome of its own (the badge draws the pill), above a card's
 * stretched link so a tap opens the sentence and does not follow the link.
 */
export const badgeButton = cva({
  base: {
    position: "relative",
    zIndex: "1",
    display: "inline-flex",
    verticalAlign: "middle",
    // Never wider than its card: in two columns at 320px the pill's words wrap inside it rather
    // than running past the card's edge.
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
export const noticeText = cva({
  base: { margin: "0", textStyle: "body.sm", color: "text.secondary" },
});
