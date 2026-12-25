import { cva } from "@repo/ui/styled-system/css";

export const form = cva({
  base: { display: "flex", flexDirection: "column", gap: "8", minWidth: 0 },
});

export const ticks = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    minWidth: 0,
    border: "none",
    margin: 0,
    padding: 0,
  },
});

export const ticksLegend = cva({
  base: { textStyle: "label.md", color: "text.primary", padding: 0, marginBottom: "3" },
});
