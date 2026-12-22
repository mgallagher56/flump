import { css } from "@repo/ui/styled-system/css";

/*
 * The grouped index (the approved features prototype, `others.css`): balanced columns that fill
 * top to bottom, so a short group never leaves a hole beside a long one. Reading and Tab order are
 * the DOM's, the app's area order, down each column. Each group is a glass card headed by a small
 * orb in its area's journey colour; its lines open smoothly.
 */
export const groupColumns = css({ columns: "22rem 3", columnGap: "5" });

export const groupCard = css({
  breakInside: "avoid",
  mb: "5",
  p: "5",
});

export const groupHead = css({ display: "flex", alignItems: "center", gap: "3", mb: "2" });

/** The group's orb: 34px. */
export const groupOrb = css({ "--orb-size": "34px" });

/** heading.lg, clearly above the 16px semibold line names (the prototype's type scale). */
export const groupTitle = css({ textStyle: "heading.lg", margin: 0, color: "text.primary" });

/**
 * The group's name as a link, its arrow inline after the last word: an inline-flex link made the
 * name one flex item, so a name that wraps ("Savings and retirement" at 375px) took the whole
 * width and left the arrow apart at the far edge.
 */
export const groupLink = css({
  display: "inline",
  color: "inherit",
  "& > svg": { display: "inline-block", verticalAlign: "-0.15em", marginInlineStart: "0.4rem" },
  textDecoration: "none",
  _hover: { textDecoration: "underline", textUnderlineOffset: "3px" },
  _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
});

export const lineList = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  "& > li + li": { borderTopWidth: "1px", borderTopStyle: "solid", borderTopColor: "border" },
});

/**
 * The words, the tag, then the chevron. On a phone the tag goes under the words, so a name and its
 * line keep the row's full width beside the chevron.
 */
export const summary = css({
  display: "grid",
  gridTemplateColumns: { base: "minmax(0, 1fr) auto", sm: "minmax(0, 1fr) auto auto" },
  alignItems: "center",
  columnGap: "3",
  rowGap: "1.5",
  py: "3",
  px: "1",
  cursor: "pointer",
  listStyle: "none",
  borderRadius: "10px",
  "&::-webkit-details-marker": { display: "none" },
  _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
});

export const summaryText = css({ display: "grid", gap: "0.1rem", minWidth: 0 });

export const lineTag = css({
  gridRow: { base: "2", sm: "1" },
  gridColumn: { base: "1", sm: "2" },
  justifySelf: "start",
});

export const lineName = css({
  textStyle: "body.md",
  fontWeight: "semibold",
  color: "text.primary",
});

export const lineText = css({ textStyle: "body.sm", color: "text.secondary" });

/** Turns as the line opens, only when motion is welcome (it stays put while a line closes). */
export const chevron = css({
  gridRow: "1",
  gridColumn: { base: "2", sm: "3" },
  color: "text.secondary",
  _motionSafe: {
    transitionProperty: "rotate",
    transitionDuration: "marketing.disclosure",
    transitionTimingFunction: "marketing.calmInOut",
  },
  "details[open]:not([data-state=closed]) &": { rotate: "180deg" },
});

export const panel = css({
  overflow: "hidden",
  display: "grid",
  gap: "2",
  px: "1",
  pb: "0.9rem",
});

export const detailText = css({ margin: 0, color: "text.secondary" });

export const moreLink = css({
  color: "primary",
  fontWeight: "semibold",
  textUnderlineOffset: "3px",
  _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
});
