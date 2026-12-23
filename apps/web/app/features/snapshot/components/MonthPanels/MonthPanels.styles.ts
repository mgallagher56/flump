import { cva } from "@repo/ui/styled-system/css";

/** One column on a phone, one row on a wide screen (at most 4 panels). */
export const panelGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", md: "repeat(auto-fit, minmax(150px, 1fr))" },
    gap: "6",
    width: "100%",
    minWidth: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

export const panel = cva({
  base: { display: "flex", flexDirection: "column", gap: "2", minWidth: 0 },
});

export const panelHead = cva({
  base: { display: "flex", flexDirection: "column", gap: "1" },
});

export const panelName = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "2",
    color: "text.primary",
    fontSize: "sm",
    fontWeight: "medium",
  },
});

/** The group's latest amount: the figure the panel is read for. */
export const panelEnd = cva({ base: { color: "text.primary", textStyle: "numeric.md" } });

/** "from £281,000": quieter than the latest amount, still AA on the card. */
export const panelStartText = cva({ base: { color: "text.secondary", fontSize: "xs" } });

/** The line, with its two month names under it: a fixed height so recharts can measure it. */
export const panelPlot = cva({
  base: { height: { base: "104px", md: "152px" }, width: "100%", minWidth: 0 },
});

/** A share beside its amount in the data table: quieter than the amount, still AA on the card. */
export const shareText = cva({
  base: { color: "text.secondary", fontVariantNumeric: "tabular-nums" },
});
