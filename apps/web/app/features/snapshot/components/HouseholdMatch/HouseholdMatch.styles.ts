import { cva } from "@repo/ui/styled-system/css";

/** Under the step's own field and buttons, flat on the step's surface. */
export const matchRoot = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "8px",
    minWidth: 0,
  },
});

export const matchRow = cva({
  base: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    columnGap: "12px",
    rowGap: "8px",
    minWidth: 0,
  },
});

export const matchedText = cva({
  base: { margin: 0, textStyle: "body.sm", color: "text.secondary", overflowWrap: "anywhere" },
});

export const matchField = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "8px",
    width: "100%",
    maxWidth: "24rem",
  },
});

export const sharedBalance = cva({ base: { fontVariantNumeric: "tabular-nums" } });
