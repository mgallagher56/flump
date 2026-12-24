import { css } from "@repo/ui/styled-system/css";

export const disc = css({
  width: "10",
  height: "10",
  flexShrink: 0,
  display: "grid",
  placeItems: "center",
  borderRadius: "full",
  backgroundColor: "currentColor",
});

/** 20px bold: large text, which 3:1 on the palest tone is enough for. */
export const initial = css({
  color: "surface.card",
  fontSize: "xl",
  fontWeight: "bold",
  lineHeight: "1",
});
