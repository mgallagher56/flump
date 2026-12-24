import { css } from "@repo/ui/styled-system/css";

const gap = "clamp(18px, 2vw, 28px)";

export const mainContent = css({ flex: "1", _focus: { outline: "none" } });

/** The balances beside one way to settle them, inside one card. */
export const pair = css({
  display: "grid",
  gap,
  "@media (min-width: 60rem)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
});

export const three = css({
  display: "grid",
  gap,
  "@media (min-width: 60rem)": { gridTemplateColumns: "repeat(3, minmax(0, 1fr))" },
});

export const insetTitle = css({ textStyle: "heading.sm", mb: "2.5" });

export const text = css({ textStyle: "body.md", color: "text.secondary", margin: 0 });

export const quiet = css({
  textStyle: "body.sm",
  color: "text.secondary",
  fontVariantNumeric: "tabular-nums",
});

export const amount = css({ textStyle: "heading.lg", fontVariantNumeric: "tabular-nums" });

/** An amount in one currency, then in the group's. */
export const exchange = css({
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "2.5",
});

export const linkPill = css({
  display: "inline-flex",
  alignItems: "center",
  gap: "2",
  mb: "3",
  px: "3",
  py: "1.5",
  borderRadius: "full",
  bg: "surface.tint.teal",
  color: "text.primary",
  textStyle: "body.sm",
  fontWeight: "semibold",
});

/** "Just one bill?": the words beside the wider picture. */
export const billRow = css({
  display: "grid",
  gap,
  alignItems: "center",
  "@media (min-width: 60rem)": { gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.45fr)" },
});

export const billWords = css({ display: "grid", gap: "4", justifyItems: "start" });

export const billTitle = css({ textStyle: "heading.xl", margin: 0, color: "text.primary" });

export const billPicture = css({ display: "grid", gap: "3" });

export const billLink = css({
  color: "primary",
  fontWeight: "semibold",
  textDecoration: "underline",
  textUnderlineOffset: "3px",
  _hover: { color: "primary.emphasis" },
  _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
});
