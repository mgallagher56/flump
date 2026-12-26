import { css } from "@repo/ui/styled-system/css";

/** A card in the corner, or across the bottom of a phone. */
export const card = css({
  position: "fixed",
  zIndex: "banner",
  insetInline: "3",
  bottom: "calc(token(spacing.3) + env(safe-area-inset-bottom, 0px))",
  display: "flex",
  flexDirection: "column",
  gap: "4",
  padding: "5",
  borderRadius: "2xl",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "border",
  backgroundColor: "surface.card",
  boxShadow: "overlay",
  color: "text.primary",
  "@media (min-width: 30rem)": { insetInlineStart: "auto", insetInlineEnd: "5", width: "96" },
});

export const words = css({ display: "flex", flexDirection: "column", gap: "1.5" });

export const heading = css({ textStyle: "heading.sm", margin: 0 });

export const detail = css({
  textStyle: "body.sm",
  color: "text.secondary",
  margin: 0,
  "& a": { color: "primary", textDecoration: "underline", textUnderlineOffset: "2px" },
});

/** The two answers look the same, so that neither is easier to choose. */
export const answers = css({ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2.5" });

export const answer = css({ minHeight: "touch", borderRadius: "full" });
