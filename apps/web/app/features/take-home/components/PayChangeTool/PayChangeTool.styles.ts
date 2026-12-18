import { cva } from "@repo/ui/styled-system/css";

export const outcome = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

export const outcomeUnit = cva({
  base: { textStyle: "body.md", color: "text.secondary" },
});

/** Spacing only: the heading itself is the shared `Heading` (`h3`, `sm`, `text.primary`). */
export const partsHeading = cva({
  base: { margin: 0, marginBottom: "2" },
});

export const actionRow = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "3" },
});

export const actionNote = cva({
  base: {
    textStyle: "body.sm",
    color: "text.muted",
    margin: 0,
    fontVariantNumeric: "tabular-nums",
  },
});
