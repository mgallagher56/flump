import { css } from "@repo/ui/styled-system/css";

/**
 * "Part of one picture": the five areas as tiles in one row on a wide screen, each with its area's
 * orb over its name. On a phone they stack, orb beside name.
 */
export const pills = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gap: "3",
  gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "repeat(5, minmax(0, 1fr))" },
});

export const pillLink = css({
  position: "relative",
  display: "flex",
  flexDirection: { lg: "column" },
  alignItems: { base: "center", lg: "flex-start" },
  gap: { base: "3", lg: "4" },
  height: "full",
  p: { base: "3", lg: "5" },
  borderRadius: "panel",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "border",
  backgroundColor: "surface.card",
  boxShadow: "card",
  color: "text.primary",
  fontWeight: "semibold",
  textDecoration: "none",
  cursor: "pointer",
  _motionSafe: {
    transitionProperty: "background-color, border-color",
    transitionDuration: "fast",
    transitionTimingFunction: "standard",
  },
  // A pill to another page answers the pointer and the keyboard alike: a firmer edge, a sunken
  // fill and the name underlined, so it reads as a link (owner feedback, 16 Dec 2026).
  "&:not([aria-current=page]):is(:hover, :focus-visible)": {
    borderColor: "border.strong",
    backgroundColor: "surface.sunken",
  },
  "&:not([aria-current=page]):is(:hover, :focus-visible) [data-pill-name]": {
    textDecoration: "underline",
    textUnderlineOffset: "3px",
  },
  // The current page: a firmer border, a heavier name and no arrow (no "You are here" text, owner
  // feedback, 20 Dec 2026). The border alone matches another pill's hover.
  "&[aria-current=page]": { borderColor: "border.strong", cursor: "default" },
  "&[aria-current=page] [data-pill-name]": { fontWeight: "bold" },
  _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
});

/** The arrow on a tile that leads to another page: at the end of the row, or in the top corner. */
export const pillArrow = css({
  flexShrink: "0",
  color: "text.secondary",
  ml: "auto",
  lg: { position: "absolute", top: "5", right: "5" },
});

export const pillOrb = css({ "--orb-size": { base: "32px", lg: "48px" } });
