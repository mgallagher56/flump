import { css } from "@repo/ui/styled-system/css";

/** Prototype 11's soft card, as the security card beside it: roomier padding, a rounder corner. */
export const mobileCard = css({
  p: "clamp(24px, 3vw, 48px)",
  borderRadius: "28px",
});

/** The words beside the phone from `md`, above it on a phone. */
export const mobileRow = css({
  display: "flex",
  flexDirection: { base: "column", md: "row" },
  alignItems: { base: "stretch", md: "center" },
  justifyContent: "space-between",
  gap: { base: "8", md: "12" },
});

export const mobileText = css({ display: "grid", gap: "4", maxWidth: "36rem" });

export const mobileTitle = css({
  textStyle: "heading.xl",
  fontSize: { base: "3xl", lg: "4xl" },
  lineHeight: "heading",
  color: "text.primary",
  margin: 0,
});

export const mobileBody = css({
  textStyle: "body.lg",
  fontSize: { base: "md", lg: "lg", "2xl": "xl" },
  lineHeight: "prose",
  color: "text.secondary",
  margin: 0,
});

export const mobileMore = css({ margin: 0 });

export const mobileLink = css({
  color: "primary",
  fontWeight: "semibold",
  textDecoration: "underline",
  textUnderlineOffset: "3px",
  _hover: { color: "primary.emphasis" },
  _focusVisible: {
    outlineWidth: "2px",
    outlineStyle: "solid",
    outlineColor: "border.focusRing",
    outlineOffset: "2px",
  },
});

/** The phone keeps its own width beside the words, as a flex item would otherwise shrink it. */
export const mobilePhone = css({
  display: "flex",
  justifyContent: "center",
  flexShrink: 0,
  width: { base: "full", md: "300px" },
});
