import { cva } from "@repo/ui/styled-system/css";

export const outcome = cva({
  base: { display: "flex", flexDirection: "column", gap: "16px", minWidth: 0 },
});

export const outcomeUnit = cva({
  base: { textStyle: "body.md", color: "text.secondary" },
});

export const partsHeading = cva({
  base: { textStyle: "label.md", color: "text.secondary", margin: 0, marginBottom: "4px" },
});

export const actionRow = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "8px" },
});

export const actionNote = cva({
  base: {
    textStyle: "body.sm",
    color: "text.muted",
    margin: 0,
    fontVariantNumeric: "tabular-nums",
  },
});
