import { cva } from "@repo/ui/styled-system/css";

export const figuresSheet = cva({
  base: { display: "flex", flexDirection: "column", gap: "8", minWidth: 0 },
});

/** Two columns of sections when there is room, one on a phone. */
export const sectionGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
    alignItems: "start",
    gap: "8",
  },
});

export const taxYear = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

export const endNotes = cva({ base: { display: "flex", flexDirection: "column", gap: "2" } });

export const note = cva({
  base: {
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});
