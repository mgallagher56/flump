import { css } from "@repo/ui/styled-system/css";

export const exampleList = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gap: "3",
  gridTemplateColumns: "minmax(0, 1fr)",
});

export const summary = css({
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr) auto",
  alignItems: "center",
  columnGap: "4",
  rowGap: "1",
  px: { base: "4", md: "6" },
  py: { base: "4", md: "5" },
  cursor: "pointer",
  listStyle: "none",
  borderRadius: "panel",
  "&::-webkit-details-marker": { display: "none" },
  _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "-2px" },
});

export const exampleTitle = css({ textStyle: "heading.md", margin: 0, color: "text.primary" });

export const exampleResult = css({
  textStyle: "body.md",
  color: "text.secondary",
  fontVariantNumeric: "tabular-nums",
});

/** Turns as the example opens, only when motion is welcome (as the features index does). */
export const chevron = css({
  gridColumn: "2",
  gridRow: "1 / span 2",
  color: "text.secondary",
  _motionSafe: {
    transitionProperty: "rotate",
    transitionDuration: "marketing.disclosure",
    transitionTimingFunction: "marketing.calmInOut",
  },
  "details[open]:not([data-state=closed]) &": { rotate: "180deg" },
});

/** The part whose height moves: no padding of its own, so it can close to nothing. */
export const panel = css({ overflow: "hidden" });

export const panelInner = css({
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  gap: "4",
  px: { base: "4", md: "6" },
  pb: { base: "5", md: "6" },
});

export const noteText = css({
  margin: 0,
  maxWidth: "42rem",
  color: "text.secondary",
  fontVariantNumeric: "tabular-nums",
});

export const table = css({
  width: "100%",
  maxWidth: "42rem",
  borderCollapse: "collapse",
  "& :is(th, td)": {
    py: "2.5",
    px: { base: "2", md: "3" },
    verticalAlign: "baseline",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border",
  },
  "& tbody tr:last-child :is(th, td)": { borderBottomWidth: 0 },
});

export const labelHeading = css({
  textStyle: "label.sm",
  textAlign: "start",
  color: "text.secondary",
});

export const amountHeading = css({
  textStyle: "label.sm",
  textAlign: "end",
  color: "text.secondary",
  fontVariantNumeric: "tabular-nums",
});

/** A row's name wraps, so two columns of amounts fit beside it on a phone. */
export const labelCell = css({
  fontWeight: "normal",
  textAlign: "start",
  color: "text.primary",
  fontVariantNumeric: "tabular-nums",
});

export const amountCell = css({
  textAlign: "end",
  whiteSpace: "nowrap",
  color: "text.primary",
  fontVariantNumeric: "tabular-nums",
});

/** The result: `!` because it shares its cell with the lighter classes above. */
export const totalCell = css({ fontWeight: "semibold!" });

export const sourcesBlock = css({ display: "grid", gap: "2" });

export const sourcesHeading = css({
  textStyle: "label.md",
  margin: 0,
  color: "text.primary",
});

export const sourceList = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gap: "2",
});

export const sourceLink = css({
  color: "primary",
  fontWeight: "semibold",
  textUnderlineOffset: "3px",
  _hover: { color: "primary.emphasis" },
  _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
});
