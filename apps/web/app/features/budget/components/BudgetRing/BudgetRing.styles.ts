import { sva } from "@repo/ui/styled-system/css";

export const budgetRing = sva({
  slots: ["root", "svg", "slice", "hit", "middle", "label", "amount"],
  base: {
    root: {
      position: "relative",
      width: { base: "13rem", md: "14.75rem" },
      aspectRatio: "square",
      mx: "auto",
    },
    svg: {
      display: "block",
      width: "100%",
      height: "100%",
      overflow: "visible",
      transform: "rotate(-90deg)",
    },
    slice: { fill: "none", stroke: "var(--stamp-ink)", pointerEvents: "none" },
    hit: { fill: "none", stroke: "transparent", pointerEvents: "stroke", cursor: "pointer" },
    middle: {
      position: "absolute",
      inset: "0",
      px: "9",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      textAlign: "center",
      pointerEvents: "none",
    },
    label: {
      margin: "0",
      textStyle: "body.sm",
      color: "text.secondary",
      fontVariantNumeric: "tabular-nums",
      overflowWrap: "anywhere",
      lineClamp: "2",
    },
    amount: {
      margin: "0",
      textStyle: "heading.lg",
      color: "text.primary",
      fontVariantNumeric: "tabular-nums",
    },
  },
});
