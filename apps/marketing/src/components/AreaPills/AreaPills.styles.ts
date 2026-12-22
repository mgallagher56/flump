import { css } from "@repo/ui/styled-system/css";

/** "Part of one picture": the five areas as pills from the heading's own left edge, each with its area's orb. */
export const pills = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "flex",
  flexWrap: "wrap",
  gap: "3",
});

export const pillLink = css({
  display: "inline-flex",
  alignItems: "center",
  gap: "0.6rem",
  py: "2",
  pl: "0.55rem",
  pr: "4",
  borderRadius: "full",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "border",
  backgroundColor: "surface.card",
  boxShadow: "sm",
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

/** The trailing arrow on a pill that leads to another page. */
export const pillArrow = css({ flexShrink: "0", color: "text.secondary" });

export const pillOrb = css({ "--orb-size": "26px" });
