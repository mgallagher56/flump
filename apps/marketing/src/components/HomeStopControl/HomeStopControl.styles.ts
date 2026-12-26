import { css, cva } from "@repo/ui/styled-system/css";

/* From 30rem (480px), as prototype 11: the roomier control and the stop's name. */

/** One frosted pill: the section nav. */
const pill = {
  display: "flex",
  alignItems: "center",
  gap: "0.5",
  padding: "0.5",
  "@media (min-width: 30rem)": { gap: "1", padding: "1" },
  borderRadius: "full",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "border",
  backgroundColor: "color-mix(in srgb, token(colors.surface.card) 94%, transparent)",
  backdropFilter: "blur(10px)",
  boxShadow: "raised",
} as const;

/**
 * Fixed at the bottom left, inside the safe area (R5). While the page scrolls it steps out of the
 * way (a short fade and drop), never while it holds focus or the pointer is on it (a control that
 * is visible must take a click: after a click focus moves to the stop's heading, and the pointer
 * still on the control keeps it); with reduced motion it simply hides and returns. The page gives its footer room for it (HomePage `pageShell`), so it never covers the
 * last lines.
 */
export const dock = css({
  position: "fixed",
  left: "2",
  // `AdvertQuestion` spans a phone's screen, so below 48rem the control sits above it.
  bottom:
    "calc(token(spacing.2) + env(safe-area-inset-bottom, 0px) + var(--advert-question-room, 0px))",
  "@media (min-width: 30rem)": {
    left: "3",
    bottom:
      "calc(token(spacing.3) + env(safe-area-inset-bottom, 0px) + var(--advert-question-room, 0px))",
  },
  "@media (min-width: 48rem)": {
    bottom: "calc(token(spacing.3) + env(safe-area-inset-bottom, 0px))",
  },
  zIndex: "banner",
  display: "flex",
  alignItems: "center",
  flexWrap: "wrap",
  gap: "2",
  transitionProperty: "opacity, translate",
  transitionDuration: "base",
  transitionTimingFunction: "standard",
  // On a phone it also waits until the reader has passed the first screen, where it would sit on
  // the main picture's figures (design review, 22 Dec 2026). Tab still brings it up.
  "@media (max-width: 47.99rem)": {
    "&[data-first-screen]:not(:focus-within)": { opacity: 0, pointerEvents: "none" },
  },
  "&[data-scrolling]:not(:focus-within):not(:hover)": {
    opacity: 0,
    pointerEvents: "none",
    _motionSafe: { translate: "0 token(spacing.3)" },
  },
});

export const nav = css(pill);

/** Real 44px buttons at every width; the next button wears the mint circle. */
export const button = cva({
  base: {
    display: "grid",
    placeItems: "center",
    width: "11",
    height: "11",
    borderRadius: "full",
    borderWidth: 0,
    cursor: "pointer",
    transitionProperty: "background-color",
    transitionDuration: "fast",
    transitionTimingFunction: "standard",
    _disabled: { opacity: 0.4, cursor: "default" },
    _focusVisible: {
      outlineWidth: "2px",
      outlineStyle: "solid",
      outlineColor: "border.focusRing",
      outlineOffset: "2px",
    },
  },
  variants: {
    next: {
      false: {
        backgroundColor: "transparent",
        color: "text.primary",
        "&:hover:not(:disabled)": { backgroundColor: "surface.subtle" },
      },
      true: {
        // The filled circle, as prototype 11: teal in light, mint in dark. Its icon clears 6.3:1
        // in light and about 10:1 in dark (allow-listed in architecture.laws.test.ts).
        backgroundColor: "primary",
        color: "primary.foreground",
        "&:hover:not(:disabled)": { backgroundColor: "primary.emphasis" },
      },
    },
  },
});

/** One grid cell for every stop's label, so the widest sets the width (`labelSizer`). */
export const label = css({
  display: "grid",
  justifyItems: "center",
  margin: 0,
  px: "1",
  "@media (min-width: 30rem)": { px: "2" },
  textStyle: "label.sm",
  color: "text.primary",
  whiteSpace: "nowrap",
  fontVariantNumeric: "tabular-nums",
});

export const count = css({ color: "text.secondary", fontVariantNumeric: "tabular-nums" });

/** The stop's name: hidden on the narrowest phones, where the count alone fits. */
export const nameText = css({
  display: "none",
  "@media (min-width: 30rem)": { display: "inline" },
});

/** The current stop's label, read by everyone. */
export const labelCell = css({ gridArea: "1 / 1" });

/**
 * Every stop's label in the same cell, never seen or read: it only holds the width. The words come
 * from its `data-count` and `data-name` through generated content, so they are not text a reader,
 * a search or a test could find; the name drops below 30rem as `nameText` does.
 */
export const labelSizer = css({
  gridArea: "1 / 1",
  visibility: "hidden",
  fontVariantNumeric: "tabular-nums",
  _before: { content: "attr(data-count)" },
  _after: {
    content: "' ' attr(data-name)",
    display: "none",
    "@media (min-width: 30rem)": { display: "inline" },
  },
});
